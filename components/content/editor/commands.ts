import { toggleMark } from "prosemirror-commands";
import { redo, redoDepth, undo, undoDepth } from "prosemirror-history";
import type { Node as PMNode } from "prosemirror-model";
import { liftListItem, wrapInList } from "prosemirror-schema-list";
import {
  EditorState,
  NodeSelection,
  Selection,
  TextSelection,
  type Command,
  type Transaction,
} from "prosemirror-state";
import type { EditorAction, ToolbarState } from "./controls";

const markNames = { bold: "strong", italic: "em", code: "code" } as const;
const lists = {
  bulletList: "bullet_list",
  orderedList: "ordered_list",
} as const;

export function findBlock(doc: PMNode, id: string) {
  let found: { pos: number; node: PMNode } | undefined;
  doc.forEach((node, pos) => {
    if (node.attrs.id === id) found = { node, pos };
  });
  return found;
}
export function linkSelection(state: EditorState) {
  const { from, to, $from, empty } = state.selection;
  const type = state.schema.marks.link;
  if (!empty) {
    let url = "";
    state.doc.nodesBetween(from, to, (node) => {
      if (!url && node.isText) url = type.isInSet(node.marks)?.attrs.href || "";
    });
    return { from, to, url, text: state.doc.textBetween(from, to, "\n") };
  }
  const parent = $from.parent;
  if (!parent.inlineContent) return { from, to, url: "", text: "" };
  const after = parent.childAfter($from.parentOffset),
    before = parent.childBefore($from.parentOffset);
  const match = [after, before].find(
    (part) => part.node && type.isInSet(part.node.marks)
  );
  if (!match?.node) return { from, to, url: "", text: "" };
  const mark = type.isInSet(match.node.marks)!;
  let left = match.index,
    right = left + 1,
    start = match.offset,
    end = start + match.node.nodeSize;
  while (left > 0 && mark.isInSet(parent.child(left - 1).marks))
    start -= parent.child(--left).nodeSize;
  while (right < parent.childCount && mark.isInSet(parent.child(right).marks))
    end += parent.child(right++).nodeSize;
  const base = $from.start();
  return {
    from: base + start,
    to: base + end,
    url: String(mark.attrs.href),
    text: parent.textBetween(start, end, ""),
  };
}

function listCommand(key: keyof typeof lists): Command {
  return (state, dispatch, view) => {
    const top = state.selection.$from.depth
      ? state.selection.$from.node(1)
      : undefined;
    const target = state.schema.nodes[lists[key]],
      item = state.schema.nodes.list_item;
    if (!top) return false;
    if (top.type === target) return liftListItem(item)(state, dispatch, view);
    if (top.type.name === "bullet_list" || top.type.name === "ordered_list") {
      const from = state.selection.$from.before(1),
        end = state.selection.to;
      if (end > from + top.nodeSize) return false;
      if (dispatch)
        dispatch(
          state.tr.setNodeMarkup(from, target, top.attrs).scrollIntoView()
        );
      return true;
    }
    if (!["paragraph", "heading", "blockquote"].includes(top.type.name))
      return false;
    // List items contain paragraphs; first convert selected heading/quote textblocks.
    const tr = state.tr;
    state.doc.nodesBetween(
      state.selection.from,
      state.selection.to,
      (node, pos) => {
        if (["heading", "blockquote"].includes(node.type.name))
          tr.setNodeMarkup(pos, state.schema.nodes.paragraph, node.attrs);
      }
    );
    const beforeWrap = EditorState.create({
      doc: tr.doc,
      selection: tr.selection,
    });
    return wrapInList(target, { id: top.attrs.id, block: top.attrs.block })(
      beforeWrap,
      dispatch
        ? (wrap) => {
            for (const step of wrap.steps) tr.step(step);
            dispatch(
              tr
                .setSelection(
                  Selection.fromJSON(tr.doc, wrap.selection.toJSON())
                )
                .scrollIntoView()
            );
          }
        : undefined,
      view
    );
  };
}

export const faqEnter: Command = (state, dispatch) => {
  const { $from } = state.selection;
  if ($from.depth !== 2 || $from.node(1).type.name !== "faq") return false;
  const tr = state.tr;
  if ($from.parent.type.name === "question") {
    const answer = $from.before(1) + 2 + $from.node(1).firstChild!.nodeSize;
    if (dispatch)
      dispatch(
        tr.setSelection(TextSelection.create(tr.doc, answer)).scrollIntoView()
      );
    return true;
  }
  if ($from.parentOffset === $from.parent.content.size) {
    const after = $from.after(1);
    if (dispatch) {
      const para = state.schema.nodes.paragraph.create();
      tr.insert(after, para).setSelection(
        TextSelection.create(tr.doc, after + 1)
      );
      dispatch(tr.scrollIntoView());
    }
    return true;
  }
  if (dispatch)
    dispatch(
      tr
        .replaceSelectionWith(state.schema.nodes.hard_break.create())
        .scrollIntoView()
    );
  return true;
};

export function insertEditorBlock(tr: Transaction, node: PMNode) {
  tr.replaceSelectionWith(node, false);
  const found = findBlock(tr.doc, node.attrs.id);
  if (!found) return tr;
  const end = found.pos + found.node.nodeSize;
  if (node.type.name === "faq")
    return tr.setSelection(TextSelection.create(tr.doc, found.pos + 2));
  if (end === tr.doc.content.size)
    tr.insert(end, node.type.schema.nodes.paragraph.create());
  return tr.setSelection(Selection.near(tr.doc.resolve(end), 1));
}

export function commandFor(
  action: EditorAction,
  state: EditorState
): Command | undefined {
  if (action in markNames)
    return toggleMark(
      state.schema.marks[markNames[action as keyof typeof markNames]]
    );
  if (action in lists) return listCommand(action as keyof typeof lists);
  if (action === "undo") return undo;
  if (action === "redo") return redo;
  if (action === "clear")
    return (current, dispatch) => {
      const { from, to, empty } = current.selection;
      if (dispatch)
        dispatch(
          (empty
            ? current.tr.setStoredMarks([])
            : current.tr.removeMark(from, to)
          ).scrollIntoView()
        );
      return true;
    };
  if (action === "unlink")
    return (current, dispatch) => {
      const range = linkSelection(current);
      if (!range.url) return false;
      if (dispatch)
        dispatch(
          current.tr
            .removeMark(range.from, range.to, current.schema.marks.link)
            .removeStoredMark(current.schema.marks.link)
            .scrollIntoView()
        );
      return true;
    };
  if (["paragraph", "h2", "h3", "quote"].includes(action)) {
    const name =
      action === "quote"
        ? "blockquote"
        : action === "paragraph"
        ? "paragraph"
        : "heading";
    const level = action === "h3" ? 3 : 2;
    return (current, dispatch) => {
      const { from, to } = current.selection;
      const type = current.schema.nodes[name];
      const attrs = (node: PMNode) => ({
        ...node.attrs,
        ...(name === "heading" ? { level } : {}),
      });
      const top = current.selection.$from.depth
        ? current.selection.$from.node(1)
        : null;
      if (
        top &&
        (top.type.name === "bullet_list" || top.type.name === "ordered_list")
      ) {
        return liftListItem(current.schema.nodes.list_item)(
          current,
          dispatch
            ? (tr) => {
                const { from: start, to: end } = tr.selection;
                const first = tr.selection.$from;
                if (first.depth === 1 && !findBlock(tr.doc, top.attrs.id))
                  tr.setNodeMarkup(first.before(1), undefined, {
                    ...first.parent.attrs,
                    id: top.attrs.id,
                    block: top.attrs.block,
                  });
                tr.setBlockType(start, end, type, attrs);
                dispatch(tr.scrollIntoView());
              }
            : undefined
        );
      }
      const tr = current.tr.setBlockType(from, to, type, attrs);
      if (!tr.docChanged) return false;
      if (dispatch) dispatch(tr.scrollIntoView());
      return true;
    };
  }
}

export function getToolbarState(
  state: EditorState,
  allowGame: boolean
): ToolbarState {
  const { selection } = state,
    { $from, from, to, empty } = selection;
  const top = $from.depth ? $from.node(1) : undefined;
  const format =
    top?.type.name === "heading"
      ? top.attrs.level === 3
        ? "h3"
        : "h2"
      : top?.type.name === "blockquote"
      ? "quote"
      : top?.type.name === "faq"
      ? "faq"
      : "paragraph";
  const active: EditorAction[] = [format],
    disabled: EditorAction[] = [];
  for (const [key, name] of Object.entries(markNames)) {
    const type = state.schema.marks[name];
    if (
      empty
        ? type.isInSet(state.storedMarks || $from.marks())
        : state.doc.rangeHasMark(from, to, type)
    )
      active.push(key as EditorAction);
  }
  if (linkSelection(state).url) active.push("link");
  else disabled.push("unlink");
  for (const [key, name] of Object.entries(lists))
    if (top?.type.name === name) active.push(key as EditorAction);
  if (!undoDepth(state)) disabled.push("undo");
  if (!redoDepth(state)) disabled.push("redo");
  if (!allowGame) disabled.push("game");
  if (selection instanceof NodeSelection || !$from.parent.inlineContent) {
    disabled.push("bold", "italic", "code", "link", "clear");
  }
  if (format === "faq" || !$from.depth || selection instanceof NodeSelection) {
    disabled.push(
      "paragraph",
      "h2",
      "h3",
      "quote",
      "bulletList",
      "orderedList"
    );
  }
  return { format, active, disabled };
}
