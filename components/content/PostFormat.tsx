"use client";

import { useState } from "react";
import { Plus, X } from "lucide-react";
import { Dropdown } from "@/components/ui/Dropdown";
import type { Entry } from "@/lib/types";
import { entryKind } from "@/lib/theme-defaults";
import { blankBlock } from "./BlockEditor";

export function PostFormat({
  entry,
  onChange,
}: {
  entry: Entry;
  onChange: (patch: Partial<Entry>) => void;
}) {
  const [tag, setTag] = useState("");
  const tags = entry.tags ?? [];
  function add() {
    const additions = tag
      .split(",")
      .map((text) => text.trim())
      .filter((text) => text && text.length <= 120);
    if (!additions.length) return;
    onChange({ tags: [...new Set([...tags, ...additions])].slice(0, 50) });
    setTag("");
  }
  function select(kind: "app" | "blog") {
    const blocks =
      kind === "app" && !entry.blocks.some((block) => block.type === "game")
        ? [blankBlock("game"), ...entry.blocks]
        : entry.blocks;
    onChange({ postKind: kind, blocks });
  }
  return (
    <>
      <label className="cms-label">
        Post format
        <Dropdown
          aria-label="Post format"
          className="cms-select"
          value={entryKind(entry)}
          onValueChange={(value) => select(value === "app" ? "app" : "blog")}
          options={[
            { value: "blog", label: "Blog article" },
            { value: "app", label: "App listing" },
          ]}
        />
      </label>
      <div className="cms-label">
        Tags
        <div className="cms-tag-input">
          <input
            className="cms-input"
            aria-label="Add tags"
            value={tag}
            maxLength={250}
            placeholder="Enter a tag"
            onChange={(e) => setTag(e.target.value)}
            onBlur={add}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === ",") {
                e.preventDefault();
                add();
              }
            }}
          />
          <button
            className="cms-icon-btn"
            type="button"
            aria-label="Add tag"
            onClick={add}
          >
            <Plus size={16} />
          </button>
        </div>
        {tags.length > 0 && (
          <span className="cms-tags">
            {tags.map((item) => (
              <button
                type="button"
                key={item}
                aria-label={`Remove tag ${item}`}
                onClick={() =>
                  onChange({ tags: tags.filter((name) => name !== item) })
                }
              >
                {item}
                <X size={12} />
              </button>
            ))}
          </span>
        )}
      </div>
    </>
  );
}
