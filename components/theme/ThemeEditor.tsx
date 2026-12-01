"use client";
import type { WorkspaceChange } from "@/lib/workspace-changes";
import type { MediaUploadContext } from "@/lib/media-context";

import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Check, ChevronRight, Eye, LockKeyhole, Monitor, RotateCcw, Save, Smartphone, Tablet } from "lucide-react";
import type {
  AppfireOptions,
  Entry,
  MediaAsset,
  PostSidebarKind,
  Site,
  Theme,
} from "@/lib/types";
import { entryKind, getAppfireOptions } from "@/lib/theme-defaults";
import { siteSchema } from "@/lib/validation";
import { ThemePreview, type PreviewDevice } from "@/components/public/ThemePreview";
import { Dropdown } from "@/components/ui/Dropdown";
import { useUnsavedChanges } from "@/components/content/useUnsavedChanges";
import {
  useTrackedMediaUpload,
  type MediaUpload,
} from "@/components/content/MediaPicker";
import type { Go } from "@/components/studio/navigation";
import { ThemeNavigation } from "./ThemeNavigation";
import { ThemeOptions } from "./ThemeOptions";
import { panelSections, type PanelSection } from "./panel-sections";
import "@/styles/editor.css";
import "@/styles/theme-panel.css";

interface Props {
  site: Site;
  sites: Site[];
  go: Go;
  onWorkspaceChange: (change: WorkspaceChange) => void;
  entries: Entry[];
  media?: MediaAsset[];
  onUpload?: MediaUpload<MediaUploadContext>;
  onSave: (site: Site, expectedRevision?: string | null) => Promise<Site>;
}

type ThemeMediaSection = Extract<MediaUploadContext, { kind: "theme" }>["section"];
const mediaSections: Partial<Record<PanelSection, ThemeMediaSection>> = {
  general: "branding",
  footer: "branding",
  home: "covers",
  ads: "advertisements",
};

export function ThemeEditor({
  site,
  entries,
  sites,
  go,
  onWorkspaceChange,
  media = [],
  onSave,
  onUpload,
}: Props) {
  const [baseline, setBaseline] = useState<Theme>(() => ({
    ...site.theme,
    appfire: getAppfireOptions(site.theme),
  }));
  const [theme, setTheme] = useState<Theme>(baseline);
  const [group, setGroup] = useState<PanelSection>("general");
  const [preview, setPreview] = useState(false);
  const [device, setDevice] = useState<PreviewDevice>("desktop");
  const userChoseDevice = useRef(false);
  const stackedPreview = useRef<HTMLElement>(null);
  const editScroll = useRef<number | null>(null);
  const [entryId, setEntryId] = useState("");
  const [sidebarKind, setSidebarKind] = useState<PostSidebarKind>("app");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const saving = useRef(false);
  const {
    upload: uploadMedia,
    uploading,
    active: activeUploads,
  } = useTrackedMediaUpload(onUpload, saving);
  const upload: MediaUpload | undefined = uploadMedia && ((file, alt) =>
    uploadMedia(file, alt, { kind: "theme", section: mediaSections[group] ?? "content" }));
  const revision = useRef<string | null>(site.revision ?? null);
  const scroller = useRef<HTMLElement>(null);
  const dirty = JSON.stringify(theme) !== JSON.stringify(baseline);
  useUnsavedChanges(dirty || busy || uploading, saving);
  const options = useMemo(() => getAppfireOptions(theme), [theme]);
  const publicEntries = entries.filter(
    (entry) => entry.siteId === site.id && entry.status === "published",
  );
  const posts = entries.filter(
    (entry) => entry.siteId === site.id && entry.type === "post",
  );
  const selectedPost = posts.find((entry) => entry.id === entryId);
  const previewEntries = selectedPost?.status === "draft"
    ? [...publicEntries, { ...selectedPost, status: "published" as const }]
    : publicEntries;
  const active = panelSections.find((section) => section.id === group)!.label;

  function togglePreview() {
    if (!preview) {
      const phone = window.matchMedia("(max-width: 680px)").matches;
      if (phone) editScroll.current = window.scrollY;
      if (!userChoseDevice.current) {
        setDevice(phone ? "mobile" : window.matchMedia("(max-width: 960px)").matches ? "tablet" : "desktop");
      }
    }
    setPreview(!preview);
  }
  useLayoutEffect(() => {
    if (editScroll.current === null) return;
    if (preview) {
      stackedPreview.current?.scrollIntoView({ block: "start", behavior: "instant" });
    } else {
      window.scrollTo({ top: editScroll.current, behavior: "instant" });
      editScroll.current = null;
    }
  }, [preview]);

  useLayoutEffect(() => {
    if (!preview || group !== "footer") return;
    const stage = stackedPreview.current?.querySelector<HTMLElement>(".cms-preview-stage");
    if (!stage) return;
    const frame = requestAnimationFrame(() => {
      const footer = stage.querySelector(".ap-footer");
      if (!footer) return;
      const headerHeight = stage.querySelector(".ap-sticky")?.getBoundingClientRect().height ?? 0;
      const offset = footer.getBoundingClientRect().top - stage.getBoundingClientRect().top - headerHeight;
      stage.scrollTo({ top: stage.scrollTop + offset, behavior: "instant" });
    });
    return () => cancelAnimationFrame(frame);
  }, [preview, group, device, entryId]);

  function previewPost(kind: PostSidebarKind) {
    if (selectedPost && entryKind(selectedPost) === kind) return;
    const matching = posts.filter((entry) => entryKind(entry) === kind);
    const first = matching.find((entry) => entry.status === "published") ?? matching[0];
    setEntryId(first?.id ?? "");
  }
  function changeSidebarKind(kind: PostSidebarKind) {
    setSidebarKind(kind);
    previewPost(kind);
  }
  function changeGroup(next: PanelSection) {
    if (
      next === group ||
      activeUploads.current ||
      !window.dispatchEvent(
        new Event("appfire:before-group", { cancelable: true }),
      )
    )
      return;
    if (editScroll.current !== null) editScroll.current = 0;
    if (group === "footer") stackedPreview.current?.querySelector(".cms-preview-stage")?.scrollTo({ top: 0 });
    setGroup(next);
    if (next === "sidebar") previewPost(sidebarKind);
    if (next === "single" || next === "history") previewPost("app");
    if (next === "home") setEntryId("");
    scroller.current?.scrollTo({ top: 0 });
    window.scrollTo(0, 0);
  }
  function changeTheme(patch: Partial<Theme>) {
    setTheme((prior) => ({ ...prior, ...patch }));
    setError("");
    setSaved(false);
  }
  function changeOptions(patch: Partial<AppfireOptions>) {
    setTheme((prior) => ({
      ...prior,
      appfire: { ...getAppfireOptions(prior), ...patch },
    }));
    setError("");
    setSaved(false);
  }
  async function save() {
    if (saving.current || activeUploads.current) return;
    if (!dirty) {
      setSaved(true);
      return;
    }
    const result = siteSchema.safeParse({ ...site, theme });
    if (!result.success) {
      const first = result.error.issues[0];
      setError(`${first.path.slice(1).join(" / ")} — ${first.message}`);
      return;
    }
    saving.current = true;
    setBusy(true);
    setError("");
    try {
      const stored = await onSave({ ...site, theme }, revision.current);
      revision.current = stored.revision ?? null;
      const persisted = {
        ...stored.theme,
        appfire: getAppfireOptions(stored.theme),
      };
      setTheme(persisted);
      setBaseline(persisted);
      setSaved(true);
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Changes could not be saved.",
      );
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }
  return (
    <div className="theme-workspace">
      <ThemeNavigation
        site={site}
        sites={sites}
        section={group}
        disabled={busy || uploading}
        onSection={changeGroup}
        onSite={(id) => go("theme", { site: id })}
        onBack={() => go("overview")}
      />
      <header className="studio-topbar theme-toolbar">
        <nav className="breadcrumbs" aria-label="Breadcrumb">
          <button type="button" className="theme-back" onClick={() => go("overview")} aria-label="Back to workspace" title="Back to workspace">
            <ArrowLeft size={16} aria-hidden /><span>Workspace</span>
          </button>
          <ChevronRight size={13} aria-hidden />
          <b>Theme studio</b>
        </nav>
        <div className="theme-actions">
          <span className="theme-save-status" role="status">
            {saved ? <><Check size={14} aria-hidden />Saved<span className="theme-sr-only"> to {site.name}</span></> : dirty ? "Unsaved changes" : ""}
          </span>
          {dirty && (
            <button
              type="button"
              className="icon-button theme-discard"
              aria-label="Discard changes"
              title="Discard changes"
              disabled={busy || uploading}
              onClick={() => {
                setTheme(baseline);
                setError("");
                setSaved(false);
              }}
            >
              <RotateCcw size={16} aria-hidden />
            </button>
          )}
          <button
            type="button"
            className="btn secondary theme-preview-toggle"
            aria-label={preview ? "Close preview" : "Live preview"}
            title={preview ? "Close preview" : "Live preview"}
            aria-pressed={preview}
            onClick={togglePreview}
          >
            <Eye size={16} aria-hidden /><span>{preview ? "Close preview" : "Live preview"}</span>
          </button>
          <button type="button" className="btn primary" aria-label={busy ? "Saving…" : "Save changes"} disabled={busy || uploading} onClick={save}>
            <Save size={16} aria-hidden />{busy ? "Saving…" : <span>Save<span className="theme-save-detail"> changes</span></span>}
          </button>
        </div>
      </header>
      <main className="theme-main" aria-label="Theme studio">
        <div className="screen-heading theme-heading">
          <div>
            <h1>{active}</h1>
            <p>{theme.name}<span aria-hidden> · </span>Version 2.0.18</p>
          </div>
        </div>
        {error && (
          <p role="alert" className="cms-message cms-error theme-error">{error}</p>
        )}
        <div className={`ap-layout${preview ? " ap-layout--preview" : ""}`} inert={busy}>
          <section className="ap-settings" aria-label={active} ref={scroller} data-group={group}>
            <div className="theme-settings-card">
              <ThemeOptions
                group={group}
                sidebarKind={sidebarKind}
                onSidebarKindChange={changeSidebarKind}
                onWorkspaceChange={onWorkspaceChange}
                site={site}
                entries={entries}
                media={media.filter((asset) => asset.siteId === site.id)}
                onUpload={upload}
                theme={theme}
                options={options}
                onTheme={changeTheme}
                onOptions={changeOptions}
              />
            </div>
          </section>
          {preview && (
            <section
              className="cms-card cms-preview-panel ap-preview"
              ref={stackedPreview}
              aria-label="Live theme preview"
            >
              <div className="cms-preview-topbar">
                <div className="ap-preview-picker">
                  <span className="cms-live-dot" aria-hidden />
                  <label htmlFor="theme-preview-destination">Preview</label>
                  <Dropdown
                    id="theme-preview-destination"
                    aria-label="Preview"
                    className="cms-select"
                    value={entryId}
                    onValueChange={(id) => {
                      setEntryId(id);
                      const post = posts.find((entry) => entry.id === id);
                      if (group === "sidebar" && post) setSidebarKind(entryKind(post));
                    }}
                    options={[
                      { value: "", label: "Homepage" },
                      ...(["app", "blog"] as const).flatMap((kind) =>
                        posts.filter((entry) => entryKind(entry) === kind).map((entry) => ({
                          value: entry.id,
                          label: entry.title + (entry.status === "draft" ? " (Draft)" : ""),
                          group: kind === "app" ? "App posts" : "Blog posts",
                        })),
                      ),
                    ]}
                  />
                </div>
                <div className="cms-device-switch">
                  {(
                    [
                      { id: "desktop", label: "Desktop preview", icon: Monitor },
                      { id: "tablet", label: "Tablet preview", icon: Tablet },
                      { id: "mobile", label: "Mobile preview", icon: Smartphone },
                    ] as const
                  ).map(({ id, label, icon: Icon }) => (
                    <button
                      key={id}
                      type="button"
                      title={label}
                      aria-label={label}
                      aria-pressed={device === id}
                      onClick={() => {
                        userChoseDevice.current = true;
                        setDevice(id);
                      }}
                    >
                      <Icon size={16} />
                    </button>
                  ))}
                </div>
              </div>
              <div className="cms-preview-stage">
                <div className={`cms-browser cms-browser--${device}`}>
                  <div className="cms-browser-bar">
                    <span aria-hidden>
                      <i />
                      <i />
                      <i />
                    </span>
                    <small>
                      <LockKeyhole size={10} />
                      {site.domain || site.slug}
                    </small>
                  </div>
                  <ThemePreview
                    device={device}
                    key={`${site.id}/${entryId}`}
                    site={{ ...site, theme }}
                    entries={previewEntries}
                    initialEntryId={entryId || null}
                  />
                </div>
              </div>
            </section>
          )}
        </div>
      </main>
    </div>
  );
}
