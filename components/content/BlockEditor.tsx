"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { baseKeymap, chainCommands } from "prosemirror-commands";
import { dropCursor } from "prosemirror-dropcursor";
import { gapCursor } from "prosemirror-gapcursor";
import { closeHistory, history } from "prosemirror-history";
import { keymap } from "prosemirror-keymap";
import { splitListItemKeepMarks, liftListItem } from "prosemirror-schema-list";
import {
  EditorState,
  NodeSelection,
  Selection,
  TextSelection,
  type SelectionBookmark,
} from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import type { Block, MediaAsset } from "@/lib/types";
import { safeLink } from "@/lib/inline-format";
import type { MediaUpload } from "./MediaPicker";
import { atomView } from "./editor/atoms";
import { cleanClipboardHtml } from "./editor/clipboard";
import { localClipboard } from "./editor/local-clipboard";
import {
  commandFor,
  faqEnter,
  findBlock,
  getToolbarState,
  insertEditorBlock,
  linkSelection,
} from "./editor/commands";
import type {
  DialogValue,
  EditorAction,
  EditorDialog,
  ToolbarState,
} from "./editor/controls";
import {
  blocksToDoc,
  docToBlocks,
  editorSchema,
  stableBlockIds,
} from "./editor/document";
import { EditorDialogs } from "./editor/EditorDialogs";
import { EditorToolbar } from "./editor/EditorToolbar";
import "prosemirror-view/style/prosemirror.css";
import "prosemirror-gapcursor/style/gapcursor.css";
import "@/styles/rich-editor.css";

export function blankBlock(type: Block["type"]): Block {
  const base = { type, id: crypto.randomUUID(), text: "" };
  if (type === "heading") return { ...base, level: 2 };
  if (type === "list") return { ...base, items: [""] };
  if (type === "faq") return { ...base, answer: "" };
  if (type === "image") return { ...base, url: "", alt: "" };
  return base;
}

interface Props {
  blocks: Block[];
  onChange: (blocks: Block[]) => void;
  media: MediaAsset[];
  onUpload?: MediaUpload;
  allowGame?: boolean;
  label?: string;
}

interface Position {
  bookmark: SelectionBookmark;
}
interface DialogPosition extends Position {
  editingId?: string;
}
const initialToolbar: ToolbarState = {
  format: "paragraph",
  active: ["paragraph"],
  disabled: ["undo", "redo", "unlink"],
};

export function BlockEditor({
  blocks,
  onChange,
  media,
  onUpload,
  allowGame = true,
  label = allowGame ? "Content" : "Custom box content",
}: Props) {
  const host = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const latest = useRef({ blocks, onChange, onUpload, allowGame, label });
  const lastBlocks = useRef(blocks);
  const dialogPosition = useRef<DialogPosition | null>(null);
  const uploads = useRef(new Set<Position>());
  const [dialog, setDialog] = useState<EditorDialog | null>(null);
  const [feedback, setFeedback] = useState("");
  const [uploadCount, setUploadCount] = useState(0);
  const [toolbar, setToolbar] = useState<ToolbarState>(initialToolbar);
  latest.current = { blocks, onChange, onUpload, allowGame, label };

  function refreshToolbar(state: EditorState) {
    const next = getToolbarState(state, latest.current.allowGame);
    setToolbar((previous) =>
      previous.format === next.format &&
      previous.active.join() === next.active.join() &&
      previous.disabled.join() === next.disabled.join()
        ? previous
        : next
    );
  }
  function closeDialog() {
    dialogPosition.current = null;
    setDialog(null);
    requestAnimationFrame(() => {
      if (!dialogPosition.current) viewRef.current?.focus();
    });
  }
  function editAtom(id: string) {
    const view = viewRef.current;
    if (!view) return;
    const at = findBlock(view.state.doc, id);
    if (!at) return;
    const kind = at.node.type.name;
    if (
      (kind !== "image" && kind !== "game") ||
      (kind === "game" && !latest.current.allowGame)
    )
      return;
    const selection = NodeSelection.create(view.state.doc, at.pos);
    view.dispatch(view.state.tr.setSelection(selection));
    dialogPosition.current = {
      bookmark: selection.getBookmark(),
      editingId: id,
    };
    setDialog({
      kind,
      block: { ...at.node.attrs.block, id, type: kind },
      isNew: false,
    });
  }
  function run(action: EditorAction) {
    const view = viewRef.current;
    if (!view || dialogPosition.current) return;
    const state = view.state;
    if (action === "link") {
      const range = linkSelection(state);
      if (!state.selection.$from.parent.inlineContent) return;
      const selection = TextSelection.create(state.doc, range.from, range.to);
      dialogPosition.current = { bookmark: selection.getBookmark() };
      setDialog({ kind: "link", text: range.text, url: range.url });
      return;
    }
    if (action === "image" || action === "game") {
      if (action === "game" && !latest.current.allowGame) return;
      if (
        state.selection instanceof NodeSelection &&
        state.selection.node.type.name === action
      ) {
        editAtom(state.selection.node.attrs.id);
        return;
      }
      dialogPosition.current = { bookmark: state.selection.getBookmark() };
      setDialog({ kind: action, block: blankBlock(action), isNew: true });
      return;
    }
    if (action === "faq") {
      const node = editorSchema.nodes.faq.createAndFill({
        id: crypto.randomUUID(),
      });
      if (node)
        view.dispatch(
          insertEditorBlock(closeHistory(state.tr), node).scrollIntoView()
        );
    } else {
      commandFor(action, state)?.(state, view.dispatch, view);
    }
    view.focus();
  }
  function applyDialog(value: DialogValue) {
    const view = viewRef.current,
      target = dialogPosition.current;
    if (!view || !target) return;
    const selected = target.bookmark.resolve(view.state.doc);
    const tr = closeHistory(view.state.tr).setSelection(selected);
    if (value.kind === "link") {
      const mark = editorSchema.marks.link;
      const url = safeLink(value.url);
      if (value.url && !url) return;
      let { from, to } = selected;
      if (url) {
        const text = value.text || url;
        if (
          view.state.doc.textBetween(from, to, "\n") !== text ||
          selected.empty
        ) {
          tr.insertText(text, from, to);
          to = from + text.length;
        }
        tr.removeMark(from, to, mark).addMark(
          from,
          to,
          mark.create({ href: url })
        );
      } else {
        tr.removeMark(from, to, mark);
      }
      tr.setSelection(TextSelection.create(tr.doc, to)).removeStoredMark(mark);
    } else if (value.kind === "remove") {
      const found = target.editingId && findBlock(tr.doc, target.editingId);
      if (!found) {
        closeDialog();
        return;
      }
      tr.delete(found.pos, found.pos + found.node.nodeSize);
      tr.setSelection(
        Selection.near(tr.doc.resolve(Math.min(found.pos, tr.doc.content.size)))
      );
    } else {
      if (value.kind === "game" && !latest.current.allowGame) {
        closeDialog();
        return;
      }
      const id = target.editingId || value.block.id || crypto.randomUUID();
      const attrs = { id, block: { ...value.block, type: value.kind, id } };
      if (target.editingId) {
        const found = findBlock(tr.doc, id);
        if (!found || found.node.type.name !== value.kind) {
          closeDialog();
          return;
        }
        tr.setNodeMarkup(found.pos, found.node.type, attrs);
        tr.setSelection(NodeSelection.create(tr.doc, found.pos));
      } else {
        insertEditorBlock(tr, editorSchema.nodes[value.kind].create(attrs));
      }
    }
    view.dispatch(tr);
    closeDialog();
  }

  function uploadFiles(view: EditorView, files: File[], pos: number) {
    const upload = latest.current.onUpload;
    if (!upload) {
      setFeedback(
        "Uploads are unavailable. Choose an image from the media library."
      );
      return;
    }
    const target: Position = {
      bookmark: Selection.near(view.state.doc.resolve(pos), 1).getBookmark(),
    };
    uploads.current.add(target);
    setUploadCount(uploads.current.size);
    setFeedback("");
    const errors: string[] = [];
    void (async () => {
      for (const file of files) {
        if (!uploads.current.has(target)) break;
        if (
          !["image/png", "image/jpeg", "image/webp"].includes(file.type) ||
          file.size > 8 * 1024 * 1024
        ) {
          errors.push(
            file.name + " must be a PNG, JPEG or WebP image under 8 MB."
          );
          continue;
        }
        try {
          const asset = await upload(file, "");
          if (!uploads.current.has(target) || viewRef.current !== view) break;
          const anchor = target.bookmark.resolve(view.state.doc),
            current = view.state.selection;
          const id = crypto.randomUUID();
          const block: Block = {
            id,
            type: "image",
            text: "",
            alt: asset.alt,
            url: asset.url,
          };
          const tr = insertEditorBlock(
            closeHistory(view.state.tr).setSelection(anchor),
            editorSchema.nodes.image.create({ id, block })
          );
          const after = tr.selection.getBookmark();
          if (!current.eq(anchor))
            tr.setSelection(current.map(tr.doc, tr.mapping));
          view.dispatch(tr);
          target.bookmark = after;
        } catch (error) {
          errors.push(
            error instanceof Error
              ? error.message
              : "The upload failed for " + file.name + "."
          );
        }
      }
      if (uploads.current.delete(target)) {
        setUploadCount(uploads.current.size);
        if (errors.length) setFeedback(errors.join(" "));
      }
    })();
  }

  useLayoutEffect(() => {
    const element = host.current;
    if (!element) return;
    const item = editorSchema.nodes.list_item;
    const keyboard = keymap({
      "Mod-z": (s, d, v) => commandFor("undo", s)!(s, d, v),
      "Mod-Shift-z": (s, d, v) => commandFor("redo", s)!(s, d, v),
      "Mod-y": (s, d, v) => commandFor("redo", s)!(s, d, v),
      "Mod-b": (s, d, v) => commandFor("bold", s)!(s, d, v),
      "Mod-i": (s, d, v) => commandFor("italic", s)!(s, d, v),
      "Mod-k": () => {
        run("link");
        return true;
      },
      "Shift-Enter": (s, d) => {
        if (!s.selection.$from.parent.inlineContent) return false;
        if (d)
          d(
            s.tr
              .replaceSelectionWith(editorSchema.nodes.hard_break.create())
              .scrollIntoView()
          );
        return true;
      },
      Enter: chainCommands(
        faqEnter,
        (s, d, v) =>
          s.selection.$from.parent.content.size === 0 &&
          liftListItem(item)(s, d, v),
        splitListItemKeepMarks(item),
        baseKeymap.Enter
      ),
    });
    const plugins = [
      stableBlockIds(),
      localClipboard(),
      history(),
      keyboard,
      keymap(baseKeymap),
      dropCursor(),
      gapCursor(),
    ];
    const view = new EditorView(element, {
      state: EditorState.create({
        doc: blocksToDoc(latest.current.blocks),
        plugins,
      }),
      nodeViews: { image: atomView(editAtom), game: atomView(editAtom) },
      attributes(state) {
        return {
          class: "cms-rich-document",
          role: "textbox",
          "aria-label": latest.current.label,
          "aria-multiline": "true",
          spellcheck: "true",
          "data-empty": String(
            state.doc.childCount === 1 &&
              state.doc.firstChild?.type.name === "paragraph" &&
              !state.doc.firstChild.content.size
          ),
          "data-placeholder": "Start writing…",
        };
      },
      transformPastedHTML: cleanClipboardHtml,
      handlePaste(current, event) {
        const files = Array.from(event.clipboardData?.files || []);
        if (!files.length) return false;
        // Chrome can deliver paste before its selectionchange notification.
        const browserSelection = current.dom.ownerDocument.getSelection();
        const range = browserSelection?.rangeCount
          ? browserSelection.getRangeAt(0)
          : null;
        const position =
          range && current.dom.contains(range.startContainer)
            ? current.posAtDOM(range.startContainer, range.startOffset)
            : current.state.selection.from;
        uploadFiles(current, files, position);
        return true;
      },
      handleDrop(current, event, _slice, moved) {
        const files = Array.from(event.dataTransfer?.files || []);
        if (moved || !files.length) return false;
        const pos =
          current.posAtCoords({ left: event.clientX, top: event.clientY })
            ?.pos ?? current.state.selection.from;
        uploadFiles(current, files, pos);
        return true;
      },
      dispatchTransaction(tr) {
        const { state, transactions } = view.state.applyTransaction(tr);
        for (const change of transactions) {
          if (!change.docChanged) continue;
          const pending = dialogPosition.current;
          if (pending) pending.bookmark = pending.bookmark.map(change.mapping);
          for (const upload of uploads.current)
            upload.bookmark = upload.bookmark.map(change.mapping);
        }
        view.updateState(state);
        refreshToolbar(state);
        if (transactions.some((t) => t.docChanged)) {
          const result = docToBlocks(state.doc);
          lastBlocks.current = result;
          latest.current.onChange(result);
        }
      },
    });
    viewRef.current = view;
    lastBlocks.current = latest.current.blocks;
    refreshToolbar(view.state);
    return () => {
      viewRef.current = null;
      dialogPosition.current = null;
      uploads.current.clear();
      view.destroy();
    };
  }, []);

  useLayoutEffect(() => {
    const view = viewRef.current;
    if (!view || blocks === lastBlocks.current) return;
    const equivalent =
      JSON.stringify(lastBlocks.current) === JSON.stringify(blocks);
    lastBlocks.current = blocks;
    if (equivalent) return;
    const doc = blocksToDoc(blocks);
    if (view.state.doc.eq(doc)) return;
    dialogPosition.current = null;
    uploads.current.clear();
    setUploadCount(0);
    setDialog(null);
    setFeedback("");
    const state = EditorState.create({ doc, plugins: view.state.plugins });
    view.updateState(state);
    refreshToolbar(state);
  }, [blocks]);

  const editorDialog = dialog && (
    <EditorDialogs
      dialog={dialog}
      media={media}
      onUpload={onUpload}
      onApply={applyDialog}
      onClose={closeDialog}
    />
  );
  // Keep nested editor forms beside the outer form in the DOM. React submit
  // events still bubble through portals, so stop them at the portal boundary.
  const parentDialog =
    editorDialog && host.current?.closest("form")?.closest("dialog");
  return (
    <div className="cms-rich-editor">
      <EditorToolbar
        state={toolbar}
        allowGame={allowGame}
        onAction={run}
        focusAfterSelect={() => viewRef.current?.dom ?? null}
      />
      <div ref={host} className="cms-rich-surface" />
      {uploadCount > 0 && (
        <p className="cms-rich-feedback" role="status">
          Uploading images…
        </p>
      )}
      {feedback && (
        <p className="cms-message cms-error" role="alert">
          {feedback}
        </p>
      )}
      {parentDialog
        ? createPortal(
            <div onSubmit={(event) => event.stopPropagation()}>
              {editorDialog}
            </div>,
            parentDialog,
          )
        : editorDialog}
    </div>
  );
}
