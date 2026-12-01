import type { Block } from "@/lib/types";

export type EditorAction =
  | "undo"
  | "redo"
  | "bold"
  | "italic"
  | "code"
  | "clear"
  | "link"
  | "unlink"
  | "paragraph"
  | "h2"
  | "h3"
  | "quote"
  | "bulletList"
  | "orderedList"
  | "faq"
  | "image"
  | "game";
export type ToolbarState = {
  active: EditorAction[];
  disabled: EditorAction[];
  format: "paragraph" | "h2" | "h3" | "quote" | "faq";
};
export type EditorDialog =
  | { kind: "link"; url: string; text: string }
  | { kind: "image" | "game"; block: Block; isNew: boolean };
export type DialogValue =
  | { kind: "link"; url: string; text: string }
  | { kind: "image" | "game"; block: Block }
  | { kind: "remove" };
