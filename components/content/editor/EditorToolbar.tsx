"use client";

import {
  Bold,
  Code,
  Gamepad2,
  ImagePlus,
  Italic,
  Link2,
  List,
  ListOrdered,
  MessageCircleQuestion,
  Redo2,
  RemoveFormatting,
  Undo2,
  type LucideIcon,
} from "lucide-react";
import { Dropdown } from "@/components/ui/Dropdown";
import type { EditorAction, ToolbarState } from "./controls";

interface Props {
  state: ToolbarState;
  onAction: (action: EditorAction) => void;
  allowGame: boolean;
  focusAfterSelect: () => HTMLElement | null;
}

interface Tool {
  action: EditorAction;
  label: string;
  icon: LucideIcon;
  toggle?: boolean;
  caption?: string;
}

const tools: Tool[][] = [
  [
    { action: "bold", label: "Bold", icon: Bold, toggle: true },
    { action: "italic", label: "Italic", icon: Italic, toggle: true },
    { action: "code", label: "Inline code", icon: Code, toggle: true },
    { action: "link", label: "Insert or edit link", icon: Link2, toggle: true },
  ],
  [
    { action: "bulletList", label: "Bullet list", icon: List, toggle: true },
    {
      action: "orderedList",
      label: "Numbered list",
      icon: ListOrdered,
      toggle: true,
    },
    { action: "clear", label: "Clear formatting", icon: RemoveFormatting },
  ],
  [
    {
      action: "image",
      label: "Insert image",
      icon: ImagePlus,
      caption: "Image",
    },
    {
      action: "faq",
      label: "Insert question and answer",
      icon: MessageCircleQuestion,
      caption: "Q&A",
    },
    {
      action: "game",
      label: "Game details",
      icon: Gamepad2,
      caption: "Game details",
    },
  ],
  [
    { action: "undo", label: "Undo", icon: Undo2 },
    { action: "redo", label: "Redo", icon: Redo2 },
  ],
];

export function EditorToolbar({ state, onAction, allowGame, focusAfterSelect }: Props) {
  const formatOptions = [
    { value: "paragraph", label: "Paragraph" },
    { value: "h2", label: "Heading 2", disabled: state.disabled.includes("h2") },
    { value: "h3", label: "Heading 3", disabled: state.disabled.includes("h3") },
    { value: "quote", label: "Quote", disabled: state.disabled.includes("quote") },
  ];
  if (state.format === "faq") {
    formatOptions.push({ value: "faq", label: "Q&A", disabled: true });
  }
  return (
    <div className="cms-rich-toolbar" role="group" aria-label="Writing tools">
      <Dropdown
        aria-label="Text style"
        className="cms-rich-style"
        value={state.format}
        onValueChange={(value) => onAction(value as ToolbarState["format"])}
        options={formatOptions}
        focusAfterSelect={focusAfterSelect}
      />
      {tools.map((group) => (
        <div className="cms-rich-tool-group" key={group[0].action}>
          {group
            .filter((tool) => allowGame || tool.action !== "game")
            .map(({ action, label, icon: Icon, caption, toggle }) => (
              <button
                key={action}
                type="button"
                className="cms-rich-tool"
                aria-label={label}
                title={label}
                aria-pressed={
                  toggle ? state.active.includes(action) : undefined
                }
                disabled={state.disabled.includes(action)}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => onAction(action)}
              >
                <Icon aria-hidden size={16} strokeWidth={1.8} />
                {caption && <span>{caption}</span>}
              </button>
            ))}
        </div>
      ))}
    </div>
  );
}
