"use client";
import { useId, useRef, useState } from "react";
import { Image as ImageIcon, Search, Trash2, Upload } from "lucide-react";
import type { MediaAsset, Site } from "@/lib/types";
import { PagedMediaGrid } from "@/components/content/PagedMediaGrid";
import { Dialog, ScreenHeading } from "./UI";

const formatSize = (size: number) =>
  size > 1048576
    ? (size / 1048576).toFixed(1) + " MB"
    : Math.ceil(size / 1024) + " KB";
type MediaProps = {
  site: Site;
  assets: MediaAsset[];
  openUpload: boolean;
  upload: (f: File, alt: string) => Promise<MediaAsset>;
  update: (id: string, alt: string) => Promise<void>;
  remove: (id: string) => Promise<void>;
};
type AssetSelection = { asset: MediaAsset; mode: "details" | "delete" };

function UploadDialog({
  onClose,
  upload,
}: {
  onClose: () => void;
  upload: MediaProps["upload"];
}) {
  const [file, setFile] = useState<File | null>(null),
    [alt, setAlt] = useState(""),
    [busy, setBusy] = useState(false),
    [err, setErr] = useState(""),
    [over, setOver] = useState(false);
  const ref = useRef<HTMLInputElement>(null);
  function select(f: File | undefined) {
    if (!f) return;
    setErr("");
    if (f.size > 8 * 1024 * 1024) {
      setErr("Choose an image up to 8 MB.");
      return;
    }
    setFile(f);
  }
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!file) return;
    setBusy(true);
    setErr("");
    try {
      await upload(file, alt);
      onClose();
    } catch (error) {
      setErr((error as Error).message);
      setBusy(false);
    }
  }
  return (
    <Dialog
      title="Upload image"
      onClose={onClose}
      dismissible={!busy}
    >
      <form className="studio-form" onSubmit={submit}>
        <input
          ref={ref}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          aria-label="Choose image file"
          hidden
          onChange={(e) => select(e.target.files?.[0])}
        />
        <button
          type="button"
          disabled={busy}
          className={"file-drop" + (over ? " over" : "")}
          onClick={() => ref.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            setOver(true);
          }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setOver(false);
            select(e.dataTransfer.files?.[0]);
          }}
        >
          <span>
            <Upload size={23} />
          </span>
          <strong>
            {file ? file.name : "Choose an image or drop it here"}
          </strong>
          <small>
            {file ? formatSize(file.size) : "JPG, PNG or WebP · Up to 8 MB"}
          </small>
        </button>
        <label>
          Alternative text
          <input
            disabled={busy}
            maxLength={500}
            value={alt}
            onChange={(e) => setAlt(e.target.value)}
            placeholder="Describe what the image shows"
          />
        </label>
        {err && (
          <p role="alert" className="form-error">
            {err}
          </p>
        )}
        <div className="form-actions">
          <button
            disabled={busy}
            type="button"
            className="btn secondary"
            onClick={onClose}
          >
            Cancel
          </button>
          <button disabled={!file || busy} className="btn primary">
            <Upload size={15} />
            {busy ? "Uploading…" : "Upload image"}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
function AssetDialog({
  selection,
  update,
  remove,
  onClose,
}: {
  selection: AssetSelection;
  update: MediaProps["update"];
  remove: MediaProps["remove"];
  onClose: () => void;
}) {
  const { asset, mode } = selection;
  const descriptionId = useId();
  const [alt, setAlt] = useState(asset.alt),
    [confirm, setConfirm] = useState(mode === "delete"),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function perform(del: boolean) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      if (del) await remove(asset.id);
      else await update(asset.id, alt);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "The image change could not be saved.");
      setBusy(false);
    }
  }
  function cancelDelete() {
    if (mode === "delete") onClose();
    else {
      setConfirm(false);
      setError("");
    }
  }
  return (
    <Dialog
      title={confirm ? "Delete image?" : "Image details"}
      describedBy={confirm ? descriptionId : undefined}
      onClose={onClose}
      dismissible={!busy}
    >
      {confirm ? (
        <p id={descriptionId} className="dialog-desc asset-delete-description">
          Deleting <strong>{asset.name}</strong> permanently removes it from this
          website’s media library and deletes its Cloudinary upload, if present.
        </p>
      ) : (
        <>
          <img className="asset-preview" src={asset.url} alt={asset.alt} />
          <strong className="file-name">{asset.name}</strong>
          <p className="dialog-desc">
            {formatSize(asset.size)} · Added{" "}
            {new Date(asset.createdAt).toLocaleDateString()}
          </p>
          <div className="studio-form">
            <label>
              Alternative text
              <textarea
                disabled={busy}
                value={alt}
                maxLength={500}
                onChange={(e) => setAlt(e.target.value)}
                rows={2}
              />
            </label>
          </div>
        </>
      )}
      {error && (
        <p role="alert" className="form-error">
          {error}
        </p>
      )}
      <div className="form-actions asset-actions">
        {confirm ? (
          <>
            <button
              className="btn secondary"
              disabled={busy}
              autoFocus
              onClick={cancelDelete}
            >
              Cancel
            </button>
            <button
              className="btn danger"
              disabled={busy}
              onClick={() => perform(true)}
            >
              {busy ? "Deleting…" : "Delete image"}
            </button>
          </>
        ) : (
          <>
            <button
              className="btn secondary"
              disabled={busy}
              onClick={() => { setError(""); setConfirm(true); }}
            >
              <Trash2 size={15} />
              Delete
            </button>
            <button
              className="btn primary"
              disabled={busy}
              onClick={() => perform(false)}
            >
              {busy ? "Saving…" : "Save details"}
            </button>
          </>
        )}
      </div>
    </Dialog>
  );
}
export function MediaLibrary({
  site,
  assets,
  openUpload,
  upload,
  update,
  remove,
}: MediaProps) {
  const [uploading, setUploading] = useState(openUpload),
    [selected, setSelected] = useState<AssetSelection | null>(null),
    [query, setQuery] = useState("");
  const filtered = assets.filter((a) =>
    (a.name + " " + a.alt).toLowerCase().includes(query.toLowerCase()),
  );
  return (
    <>
      <ScreenHeading
        title="Media library"
        description={"Manage artwork and images for " + site.name + "."}
        action={
          <button className="btn primary" onClick={() => setUploading(true)}>
            <Upload size={16} />
            Upload image
          </button>
        }
      />
      <div className="library-filter">
        <strong>
          {assets.length} {assets.length === 1 ? "image" : "images"}
        </strong>
        <div className="search-input">
          <Search size={16} />
          <input
            aria-label="Search images"
            placeholder="Search images…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
      </div>
      <PagedMediaGrid key={query} className="media-grid" assets={filtered}>
        {(asset) => (
          <div className="asset-card" key={asset.id}>
            <button
              type="button"
              className="asset-details"
              aria-label={`View details for ${asset.name}`}
              onClick={() => setSelected({ asset, mode: "details" })}
            >
              <img src={asset.url} alt={asset.alt} loading="lazy" decoding="async" />
              <span>
                <strong>{asset.name}</strong>
                <small>{formatSize(asset.size)}</small>
              </span>
            </button>
            <button
              type="button"
              className="icon-button asset-delete"
              title={`Delete ${asset.name}`}
              aria-label={`Delete ${asset.name}`}
              onClick={() => setSelected({ asset, mode: "delete" })}
            >
              <Trash2 size={16} aria-hidden="true" />
            </button>
          </div>
        )}
      </PagedMediaGrid>
      {!filtered.length && (
        <div className="studio-panel empty-panel">
          <ImageIcon />
          <h2>
            {query ? "No matching images" : "Your media library is empty"}
          </h2>
          <p>
            {query
              ? "Try a different filename or description."
              : "Upload your first cover image or game artwork."}
          </p>
        </div>
      )}
      {uploading && (
        <UploadDialog onClose={() => setUploading(false)} upload={upload} />
      )}{" "}
      {selected && (
        <AssetDialog
          selection={selected}
          update={update}
          remove={remove}
          onClose={() => setSelected(null)}
        />
      )}
    </>
  );
}
