"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, ChevronDown, Plus, Trash2 } from "lucide-react";
import { Dropdown } from "@/components/ui/Dropdown";
import { disabledEntryAds, entryAdPlacements } from "@/lib/theme-defaults";
import type {
  ContentBox,
  Entry,
  EntryAdPlacement,
  MediaAsset,
} from "@/lib/types";
import { blankBlock, BlockEditor } from "./BlockEditor";
import { type MediaUpload } from "./MediaPicker";

const anchors: Record<ContentBox["after"], string> = {
  top: "Before all sections",
  description: "After description",
  news: "After release notes",
  screenshots: "After screenshots",
  video: "After video",
  downloads: "After download links",
  versions: "After version history",
  related: "After related apps",
  bottom: "After all sections",
};

interface BoxProps {
  boxes: ContentBox[];
  onChange: (boxes: ContentBox[]) => void;
  media: MediaAsset[];
  onUpload?: MediaUpload;
}

export function CustomBoxes({ boxes, onChange, media, onUpload }: BoxProps) {
  const [open, setOpen] = useState<string | null>(null);
  const [removed, setRemoved] = useState<{
    box: ContentBox;
    index: number;
  } | null>(null);
  function patch(index: number, value: Partial<ContentBox>) {
    onChange(boxes.map((box, i) => (i === index ? { ...box, ...value } : box)));
  }
  function move(index: number, by: number) {
    const next = [...boxes];
    const [box] = next.splice(index, 1);
    next.splice(index + by, 0, box);
    onChange(next);
  }
  function add() {
    const box: ContentBox = {
      id: crypto.randomUUID(),
      title: "",
      after: "bottom",
      onDownload: false,
      onVersion: false,
      blocks: [blankBlock("paragraph")],
    };
    onChange([...boxes, box]);
    setOpen(box.id);
  }
  return (
    <div className="cms-custom-boxes">
      {boxes.map((box, index) => (
        <div key={box.id} className="cms-custom-box">
          <div className="cms-custom-head">
            <button
              type="button"
              aria-expanded={open === box.id}
              className="cms-box-toggle"
              onClick={() => setOpen(open === box.id ? null : box.id)}
            >
              <ChevronDown size={15} />
              {box.title || "Untitled box"}
            </button>
            <div className="cms-row-tools">
              <button
                className="cms-icon-btn"
                type="button"
                aria-label="Move custom box up"
                disabled={index === 0}
                onClick={() => move(index, -1)}
              >
                <ArrowUp size={14} />
              </button>
              <button
                className="cms-icon-btn"
                type="button"
                aria-label="Move custom box down"
                disabled={index === boxes.length - 1}
                onClick={() => move(index, 1)}
              >
                <ArrowDown size={14} />
              </button>
              <button
                type="button"
                className="cms-icon-btn danger"
                aria-label="Remove custom box"
                onClick={() => {
                  setRemoved({ box, index });
                  onChange(boxes.filter((b) => b.id !== box.id));
                }}
              >
                <Trash2 size={14} />
              </button>
            </div>
          </div>
          {open === box.id && (
            <div className="cms-custom-body">
              <label className="cms-label">
                Box title
                <input
                  className="cms-input"
                  maxLength={200}
                  value={box.title}
                  placeholder="e.g. Installation tips"
                  onChange={(e) => patch(index, { title: e.target.value })}
                />
              </label>
              <label className="cms-label">
                Position
                <Dropdown
                  className="cms-select"
                  aria-label="Custom box position"
                  value={box.after}
                  onValueChange={(value) =>
                    patch(index, { after: value as ContentBox["after"] })
                  }
                  options={Object.entries(anchors).map(([value, label]) => ({
                    value,
                    label,
                  }))}
                />
              </label>
              <div className="cms-checkboxes">
                <label className="cms-checkbox">
                  <input
                    type="checkbox"
                    checked={box.onDownload}
                    onChange={(e) =>
                      patch(index, { onDownload: e.target.checked })
                    }
                  />
                  Show on download page
                </label>
                <label className="cms-checkbox">
                  <input
                    type="checkbox"
                    checked={box.onVersion}
                    onChange={(e) =>
                      patch(index, { onVersion: e.target.checked })
                    }
                  />
                  Show on old version pages
                </label>
              </div>
              <BlockEditor
                blocks={box.blocks}
                onChange={(blocks) => patch(index, { blocks })}
                media={media}
                onUpload={onUpload}
                allowGame={false}
              />
            </div>
          )}
        </div>
      ))}
      {removed && (
        <div className="cms-undo">
          <span>Box removed</span>
          <button
            type="button"
            onClick={() => {
              const restored = boxes.slice();
              restored.splice(
                Math.min(removed.index, restored.length),
                0,
                removed.box,
              );
              onChange(restored);
              setRemoved(null);
            }}
          >
            Undo
          </button>
        </div>
      )}
      {boxes.length < 20 && (
        <button className="cms-btn" type="button" onClick={add}>
          <Plus size={15} />
          Add custom box
        </button>
      )}
    </div>
  );
}

const placements: Record<EntryAdPlacement, string> = {
  header: "Header",
  single: "Entry content",
  singleMiddle: "Below release notes",
  sidebar: "Sidebar",
  footer: "Footer",
};
export function EntryAds({
  entry,
  onChange,
}: {
  entry: Entry;
  onChange: (patch: Partial<Entry>) => void;
}) {
  const hidden = disabledEntryAds(entry);
  return (
    <details className="cms-entry-ads">
      <summary>Ad placements</summary>
      <p>Select the site banners you want to show on this entry.</p>
      <div className="cms-ad-checks">
        {entryAdPlacements.map((key) => (
          <label className="cms-checkbox" key={key}>
            <input
              type="checkbox"
              checked={!hidden.includes(key)}
              onChange={(event) =>
                onChange({
                  disabledAds: event.target.checked
                    ? hidden.filter((slot) => slot !== key)
                    : [...hidden, key],
                })
              }
            />
            {placements[key]}
          </label>
        ))}
      </div>
    </details>
  );
}
