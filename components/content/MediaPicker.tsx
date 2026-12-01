"use client";

import {
  ChangeEvent,
  type RefObject,
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { ImageIcon, LoaderCircle, Search, Upload, X } from "lucide-react";
import { PagedMediaGrid } from "./PagedMediaGrid";
import type { MediaAsset } from "@/lib/types";
import type { MediaUploadContext } from "@/lib/media-context";

type EntrySection = NonNullable<Extract<MediaUploadContext, { kind: "entry" }>["section"]>;
export type MediaUpload<Context = EntrySection> = (
  file: File, alt: string, context?: Context,
) => Promise<MediaAsset>;

export function forEntrySection(upload: MediaUpload | undefined, section: EntrySection): MediaUpload | undefined {
  return upload && ((file, alt) => upload(file, alt, section));
}

export function useTrackedMediaUpload<Context>(
  onUpload: MediaUpload<Context> | undefined,
  saving?: RefObject<boolean>,
) {
  const active = useRef(0);
  const [uploading, setUploading] = useState(false);
  const upload = useCallback<MediaUpload<Context>>(
    (file, alt, context) => {
      if (!onUpload || saving?.current) {
        return Promise.reject(
          new Error("Finish saving before uploading another image."),
        );
      }
      active.current++;
      setUploading(true);
      const result = Promise.resolve().then(() => onUpload(file, alt, context));
      // The editor inserts its image in the awaiting consumer. Release the guard
      // after that continuation, including any next file in a multi-image paste.
      const settle = () =>
        queueMicrotask(() => {
          active.current--;
          if (!active.current) setUploading(false);
        });
      result.then(settle, settle);
      return result;
    },
    [onUpload, saving],
  );
  return { upload: onUpload ? upload : undefined, uploading, active };
}

export function MediaPicker({
  media,
  onPick,
  onClose,
  onUpload,
}: {
  media: MediaAsset[];
  onPick: (asset: MediaAsset) => void;
  onClose: () => void;
  onUpload?: MediaUpload;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useLayoutEffect(() => {
    const element = dialog.current;
    element?.showModal();
    // Closing before unmount lets the browser restore focus to the invoking control.
    return () => element?.close();
  }, []);
  const filtered = media.filter((asset) =>
    (asset.name + " " + asset.alt).toLowerCase().includes(query.toLowerCase()),
  );
  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file || !onUpload) return;
    setBusy(true);
    setError("");
    try {
      const asset = await onUpload(file, "");
      onPick(asset);
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Upload failed. Please try another image.",
      );
    } finally {
      setBusy(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  }
  return (
    <dialog
      ref={dialog}
      className="cms-dialog cms-media-picker"
      aria-labelledby="cms-media-title"
      onCancel={(ev) => {
        ev.preventDefault();
        if (!busy) onClose();
      }}
    >
      <div className="cms-dialog-heading">
        <h2 id="cms-media-title">Choose an image</h2>
        <button
          className="cms-icon-btn"
          type="button"
          aria-label="Close media library"
          disabled={busy}
          onClick={onClose}
        >
          <X size={18} />
        </button>
      </div>
      <div className="cms-media-toolbar">
        <div className="cms-search">
          <Search size={16} />
          <input
            aria-label="Search images"
            placeholder="Search images…"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>
        {onUpload && (
          <>
            <input
              hidden
              ref={fileInput}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={upload}
            />
            <button
              type="button"
              className="cms-btn"
              disabled={busy}
              onClick={() => fileInput.current?.click()}
            >
              {busy ? <LoaderCircle size={16} /> : <Upload size={16} />}
              {busy ? "Uploading…" : "Upload"}
            </button>
          </>
        )}
      </div>
      {error && (
        <p role="alert" className="cms-error">
          {error}
        </p>
      )}
      {filtered.length ? (
        <PagedMediaGrid key={query} className="cms-media-grid" assets={filtered}>
          {(asset) => (
            <button
              key={asset.id}
              className="cms-media-tile"
              type="button"
              disabled={busy}
              onClick={() => onPick(asset)}
            >
              <img src={asset.url} loading="lazy" decoding="async" alt={asset.alt || ""} />
              <span>{asset.name}</span>
            </button>
          )}
        </PagedMediaGrid>
      ) : (
        <div className="cms-empty">
          <span>
            <ImageIcon size={24} />
          </span>
          <h3>
            {query ? "No matching images" : "Your media library is empty"}
          </h3>
          <p>
            {query
              ? "Try a different image name."
              : onUpload
                ? "Upload an image to add it to your content."
                : "Add an image in the Media Library to use it here."}
          </p>
        </div>
      )}
    </dialog>
  );
}
