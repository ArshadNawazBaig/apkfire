import type { Slice } from "prosemirror-model";
import { Plugin } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";

const tokenType = "application/x-arcadepress-editor-token";

export function localClipboard(): Plugin {
  const copies = new WeakMap<EditorView, { token: string; slice: Slice }>();
  const pending = new WeakMap<EditorView, Slice>();

  function copy(view: EditorView, event: ClipboardEvent) {
    const data = event.clipboardData;
    const cut = event.type === "cut";
    if (!data || view.state.selection.empty || (cut && !view.editable))
      return false;
    const token = globalThis.crypto?.randomUUID?.();
    if (!token) return false;
    const slice = view.state.selection.content();
    const { dom, text } = view.serializeForClipboard(slice);
    try {
      // ProseMirror's default copy handler clears all existing clipboard types.
      data.clearData();
      data.setData("text/html", dom.innerHTML);
      data.setData("text/plain", text);
      data.setData(tokenType, token);
    } catch {
      return false;
    }
    copies.set(view, { token, slice });
    event.preventDefault();
    if (cut)
      view.dispatch(
        view.state.tr
          .deleteSelection()
          .scrollIntoView()
          .setMeta("uiEvent", "cut"),
      );
    return true;
  }

  return new Plugin({
    props: {
      handleDOMEvents: {
        copy,
        cut: copy,
        paste(view, event) {
          pending.delete(view);
          const saved = copies.get(view);
          if (!saved || !event.clipboardData?.types.includes(tokenType))
            return false;
          if (event.clipboardData.getData(tokenType) !== saved.token)
            return false;
          // ProseMirror calls transformPasted synchronously for this event.
          pending.set(view, saved.slice);
          queueMicrotask(() => pending.delete(view));
          return false;
        },
      },
      transformPasted(parsed, view, plainText) {
        const saved = pending.get(view);
        pending.delete(view);
        return saved && !plainText ? saved : parsed;
      },
    },
  });
}
