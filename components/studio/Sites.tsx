"use client";

import { useId, useRef, useState, type FormEvent } from "react";
import {
  Check,
  ExternalLink,
  Globe2,
  LayoutDashboard,
  Link2,
  Pencil,
  Plus,
  Save,
  Trash2,
} from "lucide-react";
import type { Entry, Site, Workspace } from "@/lib/types";
import { useUnsavedChanges } from "@/components/content/useUnsavedChanges";
import { Dropdown } from "@/components/ui/Dropdown";
import { DEFAULT_THEME_NAME, defaultTheme } from "@/lib/theme-defaults";
import { sitePath } from "@/components/public/paths";
import { Dialog, ScreenHeading, SiteIcon } from "./UI";
import { DomainSettings } from "./DomainSettings";
import type { Go } from "./navigation";

type SiteDetails = Pick<Site, "name" | "slug" | "description" | "domain">;
type SiteSave = (
  site: Site,
  expectedRevision?: string | null,
  seedDemo?: true,
) => Promise<Site>;

function suggestSlug(name: string) {
  return name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 140)
    .replace(/-+$/g, "");
}

export function SiteForm({
  site,
  onSave,
  onClose,
  demoAvailable = false,
}: {
  demoAvailable?: boolean;
  site?: Site;
  onSave: SiteSave;
  onClose?: () => void;
}) {
  const [draft, setDraft] = useState<SiteDetails>(() => ({
    name: site?.name ?? "",
    slug: site?.slug ?? "",
    description: site?.description ?? "",
    domain: site?.domain ?? "",
  }));
  const [withDemo, setWithDemo] = useState(demoAvailable);
  const [manualSlug, setManualSlug] = useState(Boolean(site));
  const revision = useRef(site ? (site.revision ?? null) : undefined);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const changed =
    !site ||
    (Object.keys(draft) as (keyof SiteDetails)[]).some(
      (key) => draft[key] !== site[key],
    );

  const saving = useRef(false);
  useUnsavedChanges(!onClose && (changed || busy), saving);

  function update(key: keyof SiteDetails, value: string) {
    setError("");
    setSaved(false);
    if (key === "slug") setManualSlug(true);
    setDraft((prior) => ({
      ...prior,
      [key]: value,
      ...(key === "name" && !manualSlug ? { slug: suggestSlug(value) } : {}),
    }));
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (saving.current || !changed) return;
    const details = {
      name: draft.name.trim(),
      slug: draft.slug.trim(),
      domain: draft.domain.trim().toLowerCase(),
      description: draft.description.trim(),
    };
    if (!details.name || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(details.slug)) {
      setError(
        "Enter a website name and a slug using lowercase letters, numbers or hyphens.",
      );
      return;
    }
    saving.current = true;
    setBusy(true);
    setError("");
    try {
      const stored = await onSave(
        {
          ...details,
          id: site?.id ?? crypto.randomUUID(),
          theme: site?.theme ?? defaultTheme(),
        },
        revision.current,
        !site && withDemo ? true : undefined,
      );
      revision.current = stored.revision ?? null;
      setDraft(details);
      setSaved(true);
      onClose?.();
    } catch (issue) {
      setError(
        issue instanceof Error
          ? issue.message
          : "The website could not be saved.",
      );
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  const form = (
    <form className="studio-form" onSubmit={submit}>
      <label>
        Website name
        <input
          required
          disabled={busy}
          maxLength={120}
          value={draft.name}
          onChange={(e) => update("name", e.target.value)}
          placeholder="Pixel Playbook"
          autoFocus={Boolean(onClose)}
        />
      </label>
      <div className="form-cols">
        <label>
          Website slug
          <input
            required
            disabled={busy}
            maxLength={140}
            pattern="[a-z0-9]+(-[a-z0-9]+)*"
            title="Use lowercase letters, numbers and hyphens"
            value={draft.slug}
            onChange={(e) => update("slug", e.target.value)}
            placeholder="pixel-playbook"
            spellCheck={false}
            autoCapitalize="none"
          />
          <small>Local path · /sites/{draft.slug || "your-website"}</small>
        </label>
        <label>
          Domain label
          <input
            disabled={busy}
            maxLength={253}
            value={draft.domain}
            onChange={(e) => update("domain", e.target.value)}
            placeholder="pixelplaybook.local"
            spellCheck={false}
            autoCapitalize="none"
          />
          <small>Workspace display name. Connect DNS under Settings → Custom domain.</small>
        </label>
      </div>
      {!site && demoAvailable && (
        <label>
          {DEFAULT_THEME_NAME} starter
          <Dropdown
            aria-label={`${DEFAULT_THEME_NAME} starter`}
            disabled={busy}
            value={withDemo ? "demo" : "empty"}
            onValueChange={(value) => setWithDemo(value === "demo")}
            options={[
              { value: "demo", label: "Official demo layout and sample catalog" },
              { value: "empty", label: `Empty website with the ${DEFAULT_THEME_NAME} theme` },
            ]}
          />
        </label>
      )}
      <label>
        Website description
        <textarea
          disabled={busy}
          maxLength={1000}
          rows={3}
          value={draft.description}
          onChange={(e) => update("description", e.target.value)}
          placeholder="What can readers find on this website?"
        />
        <small>Used in homepage previews when the homepage description in Theme studio is blank.</small>
      </label>
      {error && (
        <p className="form-error cms-message cms-error" role="alert">
          {error}
        </p>
      )}
      {saved && !onClose && (
        <p className="cms-message cms-success" role="status">
          <Check size={15} /> Website settings saved.
        </p>
      )}
      <div className="form-actions">
        {onClose && (
          <button
            type="button"
            className="btn secondary"
            onClick={onClose}
            disabled={busy}
          >
            Cancel
          </button>
        )}
        <button
          className="btn primary"
          type="submit"
          disabled={busy || !changed}
        >
          {site ? <Save size={16} /> : <Plus size={16} />}
          {busy ? "Saving…" : site ? "Save changes" : "Create website"}
        </button>
      </div>
    </form>
  );
  return onClose ? (
    <Dialog
      title={site ? "Edit website" : "Add website"}
      onClose={onClose}
      dismissible={!busy}
    >
      {form}
    </Dialog>
  ) : form;
}

function DeleteWebsiteDialog({
  site,
  onDelete,
  onClose,
}: {
  site: Site;
  onDelete: (site: Site) => Promise<void>;
  onClose: () => void;
}) {
  const descriptionId = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function confirmDelete() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await onDelete(site);
      onClose();
    } catch (issue) {
      setError(
        issue instanceof Error ? issue.message : "The website could not be deleted.",
      );
      setBusy(false);
    }
  }

  return (
    <Dialog
      title="Delete website?"
      describedBy={descriptionId}
      dismissible={!busy}
      onClose={onClose}
    >
      <p className="dialog-desc site-delete-description" id={descriptionId}>
        Deleting <strong>{site.name}</strong> permanently removes its posts,
        pages, media library, reader feedback and theme settings. Its public
        website at <strong>{sitePath(site)}</strong> will go offline.
      </p>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <div className="form-actions">
        <button
          type="button"
          className="btn secondary"
          disabled={busy}
          onClick={onClose}
          autoFocus
        >
          Cancel
        </button>
        <button
          type="button"
          className="btn danger"
          disabled={busy}
          onClick={confirmDelete}
        >
          {busy ? "Deleting…" : "Delete website"}
        </button>
      </div>
    </Dialog>
  );
}

function WebsiteCard({
  site,
  active,
  entries,
  go,
  onEdit,
  onDelete,
}: {
  site: Site;
  active: boolean;
  entries: Entry[];
  go: Go;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const posts = entries.filter((item) => item.type === "post").length;
  const pages = entries.length - posts;
  return (
    <article className="studio-panel site-card">
      <div className="site-card-top">
        <SiteIcon alt={site.id !== "apk-arcade"} />
        {active && (
          <span className="studio-status published">
            <i />
            Active website
          </span>
        )}
      </div>
      <h2>{site.name}</h2>
      <p className="site-domain">
        <Globe2 size={14} />
        {site.domain || sitePath(site)}
      </p>
      {site.description && <p className="site-summary">{site.description}</p>}
      <div className="site-counts">
        <span>
          {posts} {posts === 1 ? "post" : "posts"}
        </span>
        <span>
          {pages} {pages === 1 ? "page" : "pages"}
        </span>
      </div>
      <div
        className="site-card-actions"
        role="group"
        aria-label={`Actions for ${site.name}`}
      >
        <button
          type="button"
          className="btn secondary"
          title="Manage website"
          aria-label={`Manage website ${site.name}`}
          onClick={() => go("overview", { site: site.id })}
        >
          <LayoutDashboard size={18} aria-hidden />
        </button>
        <a
          className="btn secondary"
          href={sitePath(site)}
          target="_blank"
          rel="noreferrer"
          title="View website in a new tab"
          aria-label={`View website ${site.name} in a new tab`}
        >
          <ExternalLink size={18} aria-hidden />
        </a>
        <button
          type="button"
          className="btn secondary"
          title="Custom domain settings"
          aria-label={`Custom domain settings for ${site.name}`}
          onClick={() => go("settings", { site: site.id, filter: "domain" })}
        >
          <Link2 size={18} aria-hidden />
        </button>
        <button
          type="button"
          className="btn secondary"
          title="Edit website"
          aria-label={`Edit website ${site.name}`}
          onClick={onEdit}
        >
          <Pencil size={18} aria-hidden />
        </button>
        <button
          type="button"
          className="btn secondary site-delete"
          title="Delete website"
          aria-label={`Delete website ${site.name}`}
          onClick={onDelete}
        >
          <Trash2 size={18} aria-hidden />
        </button>
      </div>
    </article>
  );
}

export function WebsiteList({
  sites,
  entries,
  active,
  go,
  add,
  onSave,
  onDelete,
}: {
  sites: Site[];
  entries: Entry[];
  active: string;
  go: Go;
  add: () => void;
  onSave: SiteSave;
  onDelete: (site: Site) => Promise<void>;
}) {
  const [dialog, setDialog] = useState<{
    action: "edit" | "delete";
    site: Site;
  } | null>(null);
  return (
    <section>
      <ScreenHeading
        title="Websites"
        description="Open a website to manage its content and theme."
        action={
          <button className="btn primary" type="button" onClick={add}>
            <Plus size={17} />
            Add website
          </button>
        }
      />
      <div className="sites-grid">
        {sites.map((site) => (
          <WebsiteCard
            key={site.id}
            site={site}
            entries={entries.filter((entry) => entry.siteId === site.id)}
            active={site.id === active}
            go={go}
            onEdit={() => setDialog({ action: "edit", site })}
            onDelete={() => setDialog({ action: "delete", site })}
          />
        ))}
      </div>
      {dialog?.action === "edit" && (
        <SiteForm
          site={dialog.site}
          onSave={onSave}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.action === "delete" && (
        <DeleteWebsiteDialog
          site={dialog.site}
          onDelete={onDelete}
          onClose={() => setDialog(null)}
        />
      )}
    </section>
  );
}

export function Settings({
  site,
  mode,
  onSave,
  showDomain,
  go,
}: {
  site: Site;
  mode: Workspace["mode"];
  onSave: SiteSave;
  showDomain: boolean;
  go: Go;
}) {
  return (
    <section>
      <ScreenHeading
        title="Settings"
        description={`Manage ${site.name} in your ${mode === "local" ? "local" : "connected"} workspace.`}
      />
      <nav className="site-settings-nav" aria-label="Website settings">
        <button
          type="button"
          aria-current={!showDomain ? "page" : undefined}
          onClick={() => go("settings", { site: site.id })}
        >
          Website details
        </button>
        <button
          type="button"
          aria-current={showDomain ? "page" : undefined}
          onClick={() => go("settings", { site: site.id, filter: "domain" })}
        >
          Custom domain
        </button>
      </nav>
      {showDomain ? (
        <DomainSettings key={site.id} site={site} />
      ) : (
        <section className="studio-panel settings-card">
          <div className="panel-title">
            <h2>Website details</h2>
          </div>
          <SiteForm key={site.id} site={site} onSave={onSave} />
        </section>
      )}
    </section>
  );
}
