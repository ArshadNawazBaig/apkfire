"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronLeft, Eye, PencilLine, Save } from "lucide-react";
import type { Entry, MediaAsset, Site } from "@/lib/types";
import type { MediaUploadContext } from "@/lib/media-context";
import { siteCategoryNames, withCategory } from "@/lib/categories";
import { gameWebsiteLink, secureLink, timerSeconds, websiteButtonText } from "@/lib/field-validation";
import { ThemePreview } from "@/components/public/ThemePreview";
import { BlockEditor, blankBlock } from "./BlockEditor";
import { EntrySettings } from "./EntrySettings";
import { CustomBoxes } from "./CustomBoxes";
import { EntryStatus } from "./ContentList";
import { useTrackedMediaUpload, type MediaUpload } from "./MediaPicker";
import { useUnsavedChanges } from "./useUnsavedChanges";
import "@/styles/editor.css";

interface ContentEditorProps {
  site: Site;
  kind: Entry["type"];
  entry?: Entry;
  entries?: Entry[];
  media?: MediaAsset[];
  onSave: (entry: Entry, expectedUpdatedAt?: string) => Promise<Entry | void>;
  onBack: () => void;
  onUpload?: MediaUpload<MediaUploadContext>;
}

type Recovery = { base: string; draft: Entry; slugManuallySet: boolean };

function newEntry(site: Site, type: Entry["type"]): Entry {
  const now = new Date().toISOString();
  return {
    id: crypto.randomUUID(),
    siteId: site.id,
    type,
    title: "",
    slug: "",
    excerpt: "",
    status: "draft",
    category: "",
    coverImage: "",
    author: `${site.name} Editors`,
    createdAt: now,
    updatedAt: now,
    blocks: [blankBlock("paragraph")],
    seo: { title: "", description: "", canonical: "", noindex: false },
  };
}

function slugFor(title: string) {
  return title
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, 140)
    .replace(/^-+|-+$/g, "");
}

function validationMessage(draft: Entry) {
  if (!draft.title.trim()) return "Add a title before saving.";
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(draft.slug))
    return "Choose a URL slug using lowercase letters, numbers and single hyphens.";
  if (
    draft.seo.canonical &&
    !/^https:\/\//i.test(draft.seo.canonical) &&
    !/^http:\/\/(localhost|127\.0\.0\.1|\[::1\])(?=[:/]|$)/i.test(
      draft.seo.canonical,
    )
  )
    return "Enter a full HTTPS canonical URL or leave it empty.";
  for (const block of draft.blocks) {
    if (block.type !== "game") continue;
    if (block.storeUrl && !secureLink.safeParse(block.storeUrl).success)
      return "Enter a full HTTPS address for the official game link.";
    if (
      block.liveWebsiteUrl &&
      !gameWebsiteLink.safeParse(block.liveWebsiteUrl).success
    )
      return "Enter the HTTPS address of the game’s webpage in Live game website URL.";
    if (block.websiteButtonText !== undefined && !websiteButtonText.safeParse(block.websiteButtonText).success)
      return "Use up to 150 characters for the download button text.";
    if (block.websiteRedirectDelay !== undefined && !timerSeconds.safeParse(block.websiteRedirectDelay).success)
      return "Enter a whole number from 0 to 120 for the redirect timer.";
  }
  const content = draft.blocks.flatMap((block) => [
    block,
    ...(block.downloadContent ?? []),
  ]);
  if (
    draft.status === "published" &&
    content.some(
      (block) =>
        block.type === "faq" && (!block.text.trim() || !block.answer?.trim()),
    )
  )
    return "Complete each question and answer before publishing.";
  if (
    draft.status === "published" &&
    content.some((block) => block.type === "image" && !block.url)
  )
    return "Choose an image for each image block before publishing.";
  return "";
}

function readRecovery(
  key: string,
  baseline: Entry,
  isNew: boolean,
): Recovery | null {
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return null;
    const saved = JSON.parse(raw) as Recovery;
    if (
      saved.draft.siteId !== baseline.siteId ||
      saved.draft.type !== baseline.type ||
      (!isNew && saved.draft.id !== baseline.id) ||
      !Array.isArray(saved.draft.blocks) ||
      !saved.draft.seo
    )
      return null;
    return saved;
  } catch {
    return null;
  }
}

export function ContentEditor({
  site,
  kind,
  entry,
  entries = [],
  media = [],
  onSave,
  onBack,
  onUpload,
}: ContentEditorProps) {
  const [draft, setDraft] = useState<Entry>(
    () => entry || newEntry(site, kind),
  );
  const [slugManuallySet, setSlugManuallySet] = useState(Boolean(entry));
  const [dirty, setDirty] = useState(false);
  const [ready, setReady] = useState(false);
  const [recoveryUnavailable, setRecoveryUnavailable] = useState(false);
  const [preview, setPreview] = useState(false);
  const [olderRecovery, setOlderRecovery] = useState<Recovery | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [savedAt, setSavedAt] = useState<string | undefined>(entry?.updatedAt);
  const writingFocus = useRef<HTMLElement | null>(null);
  const baseline = useRef(draft);
  const initialCategories = useRef(site.theme.appfire);
  const initialVersion = useRef(entry?.updatedAt);
  const recoveryKey = `apkfire:editor:${site.id}:${kind}:${entry?.id || "new"}`;
  const saving = useRef(false);
  const { upload: uploadMedia, uploading, active } = useTrackedMediaUpload(onUpload, saving);
  const upload: MediaUpload | undefined = uploadMedia && ((file, alt, section = "content") =>
    uploadMedia(file, alt, {
      kind: "entry",
      entryId: draft.id,
      entryType: draft.type,
      section,
    }));
  useUnsavedChanges(dirty || busy || uploading, saving, recoveryKey);
  useEffect(() => {
    const saved = readRecovery(
      recoveryKey,
      baseline.current,
      !initialVersion.current,
    );
    if (saved && saved.base !== (initialVersion.current ?? "new"))
      setOlderRecovery(saved);
    else if (saved) {
      setDraft(withCategory(initialCategories.current, saved.draft));
      setDirty(true);
      setSlugManuallySet(saved.slugManuallySet);
      setNotice("Recovered your edits from this tab.");
    }
    setReady(true);
  }, [recoveryKey]);
  useEffect(() => {
    if (!ready || !dirty) return;
    let pending = true;
    function storeDraft() {
      if (!pending) return;
      try {
        sessionStorage.setItem(recoveryKey, JSON.stringify({
          base: savedAt || "new",
          draft,
          slugManuallySet,
        } satisfies Recovery));
        pending = false;
        setRecoveryUnavailable(false);
      } catch {
        setRecoveryUnavailable(true);
      }
    }
    function onVisibilityChange() {
      if (document.visibilityState === "hidden") storeDraft();
    }
    const timer = window.setTimeout(storeDraft, 300);
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("pagehide", storeDraft);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("pagehide", storeDraft);
    };
  }, [ready, dirty, draft, slugManuallySet, savedAt, recoveryKey]);
  function resolveRecovery(restore: boolean) {
    if (restore && olderRecovery) {
      setDraft(withCategory(site.theme.appfire, olderRecovery.draft));
      setSlugManuallySet(olderRecovery.slugManuallySet);
      setDirty(true);
      setNotice("Recovered edits are open. Review them before saving.");
    } else {
      try {
        sessionStorage.removeItem(recoveryKey);
      } catch {
        /* Tab storage is optional. */
      }
    }
    setOlderRecovery(null);
  }
  function update(patch: Partial<Entry>) {
    setDraft((previous) => ({ ...previous, ...patch }));
    setDirty(true);
    setNotice("");
    setError("");
  }
  function togglePreview(button: HTMLButtonElement) {
    if (active.current) return;
    setPreview(!preview);
    if (preview)
      requestAnimationFrame(() => {
        if (
          document.activeElement === button &&
          writingFocus.current?.isConnected
        ) {
          writingFocus.current.focus({ preventScroll: true });
        }
      });
  }
  async function persist(status: Entry["status"]) {
    if (saving.current || active.current) return;
    const next = {
      ...draft,
      status,
      title: draft.title.trim(),
      slug: draft.slug.trim(),
      seo: { ...draft.seo, canonical: draft.seo.canonical.trim() },
    };
    const invalid = validationMessage(next);
    if (invalid) {
      setError(invalid);
      return;
    }
    saving.current = true;
    setBusy(true);
    setError("");
    try {
      const stored = await onSave(next, savedAt);
      if (stored) setSavedAt(stored.updatedAt);
      setDraft(stored || next);
      setDirty(false);
      setNotice(
        status === "draft"
          ? "Draft saved."
          : `${kind === "post" ? "Post" : "Page"} published.`,
      );
      try {
        sessionStorage.removeItem(recoveryKey);
      } catch {
        /* Tab storage is optional. */
      }
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Your changes could not be saved. Please try again.",
      );
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }
  const words = useMemo(() => {
    const text = draft.blocks
      .flatMap((block) => [
        block.text,
        block.answer || "",
        ...(block.items || []),
      ])
      .join(" ")
      .trim();
    return text ? text.split(/\s+/).length : 0;
  }, [draft.blocks]);
  const siteMedia = useMemo(() => media.filter(asset => asset.siteId === site.id), [media, site.id]);
  const categories = useMemo(() => kind === "post" ? siteCategoryNames(site, entries) : [], [kind, site, entries]);
  return (
    <section className="cms-workview">
      <button type="button" className="cms-back" onClick={onBack}>
        <ChevronLeft size={15} />
        {kind === "post" ? "Posts" : "Pages"}
      </button>
      <header className="cms-view-header cms-editor-header">
        <div>
          <h1>
            {entry ? "Edit" : "New"} {kind}
          </h1>
          <div className="cms-edit-meta">
            <EntryStatus status={draft.status} />
            <span>{site.name}</span>
          </div>
        </div>
        <div className="cms-editor-actions">
          <button
            type="button"
            className="cms-btn"
            aria-pressed={preview}
            disabled={uploading}
            onClick={(event) => togglePreview(event.currentTarget)}
          >
            {preview ? <PencilLine size={16} /> : <Eye size={16} />}
            {preview ? "Edit content" : "Preview"}
          </button>
          <button
            type="button"
            className="cms-btn"
            disabled={!ready || busy || uploading || Boolean(olderRecovery)}
            onClick={() => persist("draft")}
          >
            <Save size={15} />
            {draft.status === "published" ? "Move to draft" : "Save draft"}
          </button>
          <button
            type="button"
            className="cms-btn cms-btn-primary"
            disabled={!ready || busy || uploading || Boolean(olderRecovery)}
            onClick={() => persist("published")}
          >
            <Check size={16} />
            {busy
              ? "Saving…"
              : draft.status === "published"
                ? "Update"
                : "Publish"}
          </button>
        </div>
      </header>
      {error && (
        <p role="alert" className="cms-message cms-error">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="cms-message cms-success">
          {notice}
        </p>
      )}
      {recoveryUnavailable && dirty && (
        <p role="status" className="cms-message">
          This browser could not keep a recovery copy. Save your changes before closing the tab.
        </p>
      )}
      {olderRecovery && (
        <div
          className="cms-recovery"
          role="region"
          aria-label="Version conflict"
        >
          <strong>This content changed since your last edit</strong>
          <p>
            The saved version is open below. You can recover your tab’s edits
            and review them before saving again.
          </p>
          <div>
            <button
              type="button"
              className="cms-btn"
              onClick={() => resolveRecovery(true)}
            >
              Recover tab edits
            </button>
            <button
              type="button"
              className="cms-btn"
              onClick={() => resolveRecovery(false)}
            >
              Keep saved version
            </button>
          </div>
        </div>
      )}
      <div className="cms-editor-grid" inert={busy || Boolean(olderRecovery)}>
        {preview && (
          <div className="cms-card cms-draft-preview ap-article-preview">
            <ThemePreview
              site={site}
              initialEntryId={draft.id}
              entries={[
                ...entries.filter(
                  (item) =>
                    item.siteId === site.id &&
                    item.id !== draft.id &&
                    item.status === "published",
                ),
                {
                  ...draft,
                  title: draft.title || "Untitled",
                  status: "published",
                },
              ]}
            />
          </div>
        )}
        <div
          className="cms-card cms-writing-surface"
          hidden={preview}
          onFocusCapture={(event) => {
            if (event.target.matches("input, textarea, [contenteditable=true]"))
              writingFocus.current = event.target;
          }}
        >
          <label className="cms-title-label">
            Title
            <input
              className="cms-entry-title"
              maxLength={300}
              placeholder={`Add ${kind} title`}
              value={draft.title}
              onChange={(e) =>
                update({
                  title: e.target.value,
                  ...(!slugManuallySet
                    ? { slug: slugFor(e.target.value) }
                    : {}),
                })
              }
            />
          </label>
          <div className="cms-writing-heading">
            <h2>Content</h2>
            <span>
              {words} {words === 1 ? "word" : "words"} ·{" "}
              {Math.max(1, Math.ceil(words / 200))} min read
            </span>
          </div>
          <BlockEditor
            blocks={draft.blocks}
            media={siteMedia}
            onUpload={upload}
            onChange={(blocks) => update({ blocks })}
          />
          <details className="cms-entry-boxes">
            <summary>
              Custom boxes <span>{draft.customBoxes?.length ?? 0}</span>
            </summary>
            <CustomBoxes
              boxes={draft.customBoxes ?? []}
              onChange={(customBoxes) => update({ customBoxes })}
              media={siteMedia}
              onUpload={upload}
            />
          </details>
        </div>
        <EntrySettings
          site={site}
          draft={draft}
          categories={categories}
          onChange={update}
          onSlugChange={(slug) => {
            setSlugManuallySet(Boolean(slug));
            update({ slug });
          }}
          media={siteMedia}
          onUpload={upload}
        />
      </div>
    </section>
  );
}
