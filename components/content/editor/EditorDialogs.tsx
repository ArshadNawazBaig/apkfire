"use client";

import { useState } from "react";
import { Dialog } from "@/components/studio/UI";
import { plainInlineText, safeLink } from "@/lib/inline-format";
import { hasDownloadContent } from "@/lib/entry-display";
import type { Block, MediaAsset } from "@/lib/types";
import {
  MediaPicker,
  useTrackedMediaUpload,
  type MediaUpload,
} from "../MediaPicker";
import { GameFields } from "../GameFields";
import type { DialogValue, EditorDialog } from "./controls";

interface Props {
  dialog: EditorDialog;
  media: MediaAsset[];
  onUpload?: MediaUpload;
  onClose: () => void;
  onApply: (value: DialogValue) => void;
}

function LinkDialog({
  initial,
  onClose,
  onApply,
}: {
  initial: Extract<EditorDialog, { kind: "link" }>;
} & Pick<Props, "onClose" | "onApply">) {
  const [text, setText] = useState(initial.text);
  const [url, setUrl] = useState(initial.url);
  const [error, setError] = useState("");
  return (
    <Dialog title={initial.url ? "Edit link" : "Insert link"} onClose={onClose}>
      <form
        className="cms-rich-form"
        onSubmit={(event) => {
          event.preventDefault();
          const href = safeLink(url.trim());
          if (!href) {
            setError(
              "Enter a full web address, a site path, or a #section link.",
            );
            return;
          }
          onApply({ kind: "link", url: href, text: text || href });
        }}
      >
        <label className="cms-label">
          Link text
          <input
            className="cms-input"
            value={text}
            maxLength={50000}
            onChange={(event) => setText(event.target.value)}
          />
        </label>
        <label className="cms-label">
          Link URL
          <input
            className="cms-input"
            placeholder="https://"
            autoFocus
            autoComplete="url"
            maxLength={2048}
            value={url}
            onChange={(event) => {
              setUrl(event.target.value);
              setError("");
            }}
          />
        </label>
        {error && (
          <p role="alert" className="cms-error">
            {error}
          </p>
        )}
        <div className="cms-rich-actions">
          {initial.url && (
            <button
              type="button"
              className="cms-rich-remove"
              onClick={() => onApply({ kind: "link", url: "", text })}
            >
              Remove link
            </button>
          )}
          <button type="button" className="cms-btn" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="cms-btn cms-btn-primary">
            {initial.url ? "Update link" : "Insert link"}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

function EmbedDialog({
  dialog,
  media,
  onUpload,
  onClose,
  onApply,
}: Omit<Props, "dialog"> & {
  dialog: Exclude<EditorDialog, { kind: "link" }>;
}) {
  const [block, setBlock] = useState(dialog.block);
  const { upload, uploading, active } = useTrackedMediaUpload(onUpload);
  const [picking, setPicking] = useState(
    dialog.kind === "image" && !dialog.block.url,
  );
  function update(patch: Partial<Block>) {
    setBlock((current) => ({ ...current, ...patch }));
  }
  if (picking)
    return (
      <MediaPicker
        media={media}
        onUpload={upload}
        onClose={() =>
          block.url || !dialog.isNew ? setPicking(false) : onClose()
        }
        onPick={(asset) => {
          update({ url: asset.url, alt: asset.alt });
          setPicking(false);
        }}
      />
    );
  const isImage = dialog.kind === "image";
  const label = isImage ? "image" : "game details";
  return (
    <Dialog
      title={(dialog.isNew ? "Insert " : "Edit ") + label}
      wide={!isImage}
      onClose={onClose}
    >
      <form
        className="cms-rich-form"
        onSubmit={(event) => {
          event.preventDefault();
          if (active.current) return;
          onApply({
            kind: dialog.kind,
            block:
              block.downloadContent &&
              !hasDownloadContent(block.downloadContent)
                ? { ...block, downloadContent: undefined }
                : block,
          });
        }}
      >
        {isImage ? (
          <>
            {block.url && (
              <img
                className="cms-rich-image-preview"
                src={block.url}
                alt={block.alt || ""}
              />
            )}
            <button
              className="cms-btn cms-rich-replace"
              type="button"
              onClick={() => setPicking(true)}
            >
              {block.url ? "Replace image" : "Choose image"}
            </button>
            <label className="cms-label">
              Alternative text
              <input
                className="cms-input"
                maxLength={500}
                value={block.alt || ""}
                onChange={(event) => update({ alt: event.target.value })}
              />
            </label>
            <label className="cms-label">
              Caption
              <input
                className="cms-input"
                maxLength={50000}
                value={plainInlineText(block)}
                onChange={(event) =>
                  update({ text: event.target.value, formatting: [] })
                }
              />
            </label>
          </>
        ) : (
          <GameFields
            block={block}
            update={update}
            media={media}
            onUpload={upload}
          />
        )}
        <div className="cms-rich-actions">
          {!dialog.isNew && (
            <button
              type="button"
              className="cms-rich-remove"
              onClick={() => onApply({ kind: "remove" })}
            >
              Remove {label}
            </button>
          )}
          <button type="button" className="cms-btn" onClick={onClose}>
            Cancel
          </button>
          <button
            type="submit"
            className="cms-btn cms-btn-primary"
            disabled={uploading || (isImage && !block.url)}
          >
            {(dialog.isNew ? "Insert " : "Update ") + label}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

export function EditorDialogs({ dialog, ...props }: Props) {
  return dialog.kind === "link" ? (
    <LinkDialog
      initial={dialog}
      onClose={props.onClose}
      onApply={props.onApply}
    />
  ) : (
    <EmbedDialog dialog={dialog} {...props} />
  );
}
