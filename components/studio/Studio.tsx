"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Check, ChevronRight, FileText, Plus, RefreshCw } from "lucide-react";
import dynamic from "next/dynamic";
import { mergeWorkspaceChange, type WorkspaceChange } from "@/lib/workspace-changes";
import * as api from "@/lib/client";
import { withCategory } from "@/lib/categories";
import type { Entry, MediaAsset, Site, Workspace } from "@/lib/types";
import type { MediaUploadContext } from "@/lib/media-context";
import { ContentList } from "@/components/content/ContentList";
import { Overview } from "./Overview";
import { Shell } from "./Shell";
import { WebsiteList, SiteForm, Settings } from "./Sites";
import { MediaLibrary } from "./MediaLibrary";
import { SeoCenter } from "./SeoCenter";
import { ScreenHeading, StudioBrand } from "./UI";
import { readRoute, viewLabel, type Go, type Route } from "./navigation";

const ContentEditor = dynamic(() => import("@/components/content/ContentEditor").then(m => m.ContentEditor), {
  loading: () => <p role="status">Loading content editor…</p>,
});
const ThemeEditor = dynamic(() => import("@/components/theme/ThemeEditor").then(m => m.ThemeEditor), {
  loading: () => <p role="status">Loading theme editor…</p>,
});
const UserAccess = dynamic(() => import("./UserAccess").then(m => m.UserAccess), {
  loading: () => <p role="status">Loading user access…</p>,
});

function routeHash(route: Route) {
  const params = new URLSearchParams({ view: route.view });
  if (route.site) params.set("site", route.site);
  if (route.entry) params.set("entry", route.entry);
  if (route.filter) params.set("filter", route.filter);
  return "#" + params.toString();
}
function needsSignIn(workspace: Workspace | null) {
  return !!workspace && !workspace.user && (workspace.googleSignIn || workspace.mode === "connected");
}
function CredentialsGate({
  workspace,
  error,
  retry,
  add,
  manageAccess,
}: {
  workspace: Workspace | null;
  error: string;
  retry: () => void;
  add: () => void;
  manageAccess?: () => void;
}) {
  return (
    <main className="gate-screen">
      <div className="gate-card">
        <StudioBrand />
        {error ? (
          <>
            <h1>Workspace unavailable</h1>
            <p role="alert">{error}</p>
            <button className="btn secondary" onClick={retry}>
              <RefreshCw size={16} />
              Try again
            </button>
          </>
        ) : needsSignIn(workspace) ? (
          <>
            <h1>Sign in to your studio</h1>
            <p>Use your approved Google account to manage your websites.</p>
            <a className="btn primary" href="/auth/google">
              Continue with Google
            </a>
          </>
        ) : (
          <>
            <h1>Create your first website</h1>
            <p>
              Set up a website to start writing posts and customizing your
              theme.
            </p>
            <div className="gate-actions">
              <button className="btn primary" onClick={add}>
                <Plus size={16} />
                Add website
              </button>
              {manageAccess && (
                <button className="btn secondary" onClick={manageAccess}>User access</button>
              )}
            </div>
          </>
        )}
      </div>
    </main>
  );
}
function DraftList({ entries, go }: { entries: Entry[]; go: Go }) {
  const drafts = entries
    .filter((e) => e.status === "draft")
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  return (
    <>
      <ScreenHeading
        title="Drafts"
        description="Continue writing your unpublished posts and pages."
      />
      <section className="studio-panel audit-list">
        {drafts.map((e) => (
          <button
            key={e.id}
            onClick={() =>
              go(e.type === "post" ? "post-editor" : "page-editor", {
                entry: e.id,
              })
            }
          >
            <FileText size={18} />
            <span>
              <strong>{e.title}</strong>
              <small>
                {e.type === "post" ? "Post" : "Page"} · {e.category}
              </small>
            </span>
            <ChevronRight size={16} />
          </button>
        ))}
        {!drafts.length && (
          <p className="inner-empty">There are no drafts for this website.</p>
        )}
      </section>
    </>
  );
}
export function Studio({
  initial,
  initialError = "",
  loadOnMount = false,
}: {
  initial: Workspace | null;
  initialError?: string;
  loadOnMount?: boolean;
}) {
  const [workspace, setWorkspace] = useState(initial),
    [problem, setProblem] = useState(initialError);
  const [loading, setLoading] = useState(loadOnMount);
  const [route, setRoute] = useState<Route>({ view: "overview" }),
    [newSite, setNewSite] = useState(false),
    [toast, setToast] = useState("");
  const currentRoute = useRef(route);
  const canManageUsers = workspace?.mode === "connected" && workspace.user?.isSuperAdmin === true;
  const applyChange = useCallback((change: WorkspaceChange) => {
    setWorkspace((current) => current ? mergeWorkspaceChange(current, change) : current);
  }, []);
  const site =
    workspace?.sites.find((s) => s.id === route.site) || workspace?.sites[0];
  const entries = useMemo(() => {
    const records =
      workspace?.entries.filter((entry) => entry.siteId === site?.id) ?? [];
    // The theme preview applies its own unsaved category edits to the original assignments.
    return route.view === "theme"
      ? records
      : records.map((entry) => withCategory(site?.theme.appfire, entry));
  }, [workspace?.entries, site, route.view]);
  const media = useMemo(
    () => workspace?.media.filter((asset) => asset.siteId === site?.id) ?? [],
    [workspace?.media, site?.id],
  );
  useEffect(() => {
    const initialRoute = readRoute();
    currentRoute.current = initialRoute;
    setRoute(initialRoute);
    const sync = () => {
      const next = readRoute();
      if (routeHash(next) === routeHash(currentRoute.current)) return;
      if (
        !window.dispatchEvent(
          new Event("studio:before-navigate", { cancelable: true }),
        )
      ) {
        window.history.replaceState(null, "", routeHash(currentRoute.current));
        return;
      }
      window.dispatchEvent(new Event("studio:navigated"));
      currentRoute.current = next;
      setRoute(next);
    };
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);
  useEffect(() => {
    if (!loadOnMount) return;
    let live = true;
    api
      .loadWorkspace()
      .then((next) => {
        if (live) setWorkspace(next);
      })
      .catch((error) => {
        if (live) setProblem(error.message);
      })
      .finally(() => {
        if (live) setLoading(false);
      });
    return () => {
      live = false;
    };
  }, [loadOnMount]);
  useEffect(() => {
    document.title = viewLabel(route.view) + " · ArcadePress";
  }, [route.view]);
  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(""), 3300);
    return () => window.clearTimeout(id);
  }, [toast]);
  const changeRoute = useCallback((next: Route, replace = false) => {
    const href = routeHash(next);
    if (window.location.hash !== href) {
      if (replace) window.history.replaceState(null, "", href);
      else window.history.pushState(null, "", href);
    }
    if (href !== routeHash(currentRoute.current)) window.dispatchEvent(new Event("studio:navigated"));
    currentRoute.current = next;
    setRoute(next);
    window.scrollTo(0, 0);
  }, []);
  useEffect(() => {
    if (!workspace || needsSignIn(workspace)) return;
    const firstSite = workspace.sites[0];
    if (route.view === "users" && !canManageUsers) {
      changeRoute({ view: "overview", site: firstSite?.id }, true);
      return;
    }
    const missingSelection = route.view === "sites" && !route.site && firstSite;
    const removedSelection = route.site && !workspace.sites.some((item) => item.id === route.site);
    if (missingSelection || removedSelection)
      changeRoute({ view: "sites", site: firstSite?.id }, true);
  }, [workspace, route.view, route.site, canManageUsers, changeRoute]);
  const go: Go = (view, opts = {}) => {
    const next = { view, site: opts.site || site?.id, ...opts };
    if (routeHash(next) === routeHash(currentRoute.current)) return;
    if (
      !window.dispatchEvent(
        new Event("studio:before-navigate", { cancelable: true }),
      )
    )
      return;
    changeRoute(next);
  };
  const notify = (s: string) => setToast(s);
  async function refresh() {
    try {
      setWorkspace(await api.loadWorkspace());
      setProblem("");
    } catch (err) {
      setProblem((err as Error).message);
    }
  }
  async function createSite(
    s: Site,
    expectedRevision?: string | null,
    seedDemo?: true,
  ) {
    if (
      !window.dispatchEvent(
        new Event("studio:before-navigate", { cancelable: true }),
      )
    )
      throw new Error(
        "Your editor has unsaved changes. Save your work before switching websites.",
      );
    const saved = await persistSite(s, expectedRevision, seedDemo);
    setNewSite(false);
    changeRoute({ view: "overview", site: s.id });
    notify("Website created");
    return saved;
  }
  const siteModal = newSite ? (
    <SiteForm
      demoAvailable={workspace?.mode === "local"}
      onClose={() => setNewSite(false)}
      onSave={createSite}
    />
  ) : null;
  const openAdd = () => setNewSite(true);
  const status = toast && (
    <div className="studio-toast" role="status">
      <Check size={16} />
      {toast}
    </div>
  );
  if (loading)
    return (
      <main className="gate-screen">
        <div className="gate-card">
          <StudioBrand />
          <p role="status">Loading workspace…</p>
        </div>
      </main>
    );
  if (!site && !problem && canManageUsers && route.view === "users") {
    return (
      <main className="studio-main access-standalone">
        <button className="btn secondary" onClick={() => go("overview")}>
          <ArrowLeft size={16} aria-hidden /> Back to workspace
        </button>
        <UserAccess />
      </main>
    );
  }
  if (
    !workspace ||
    !site ||
    needsSignIn(workspace) ||
    problem
  )
    return (
      <>
        <CredentialsGate
          workspace={workspace}
          error={problem}
          retry={refresh}
          add={openAdd}
          manageAccess={canManageUsers ? () => go("users") : undefined}
        />
        {siteModal}
        {status}
      </>
    );
  const activeSite = site;
  async function persistSite(
    s: Site,
    expectedRevision?: string | null,
    seedDemo?: true,
  ) {
    const change = await api.saveSite(s, expectedRevision, seedDemo);
    applyChange(change);
    return change.site;
  }
  async function saveSite(s: Site, expectedRevision?: string | null) {
    const saved = await persistSite(s, expectedRevision);
    notify("Changes saved");
    return saved;
  }
  async function deleteSite(target: Site) {
    applyChange(await api.deleteSite(target.id, target.revision ?? null));
    notify(`${target.name} deleted`);
  }
  async function saveEntry(e: Entry, expected?: string) {
    const options = activeSite.theme.appfire;
    const display = withCategory(options, e);
    if (e.category.trim() && !display.category) {
      throw new Error(
        "This category is unavailable. Choose another category or leave it blank.",
      );
    }
    const original = workspace?.entries.find(
      (item) => item.siteId === e.siteId && item.id === e.id,
    );
    // Keep the stored assignment when an editor changes another field. This also
    // allows a restored category to recover the posts previously assigned to it.
    const category =
      original && withCategory(options, original).category === display.category
        ? original.category
        : display.category;
    const change = await api.saveEntry(
      activeSite.id,
      { ...e, category },
      expected,
    );
    applyChange(change);
    const saved = change.entry;
    if (!route.entry) {
      const updated = { ...route, site: activeSite.id, entry: saved.id };
      window.history.replaceState(null, "", routeHash(updated));
      currentRoute.current = updated;
      setRoute(updated);
    }
    notify(e.status === "draft" ? "Draft saved" : "Content published");
    return withCategory(options, saved);
  }
  async function upload(file: File, alt: string, context?: MediaUploadContext): Promise<MediaAsset> {
    const change = await api.uploadMedia(activeSite.id, file, alt, context);
    applyChange(change);
    notify("Image added to library");
    return change.asset;
  }
  function renderView() {
    const view = route.view;
    if (view === "users") return canManageUsers ? <UserAccess /> : null;
    if (view === "overview")
      return (
        <Overview site={activeSite} entries={entries} media={media} go={go} />
      );
    if (view === "sites")
      return (
        <WebsiteList
          sites={workspace!.sites}
          entries={workspace!.entries}
          active={activeSite.id}
          go={go}
          add={openAdd}
          onSave={saveSite}
          onDelete={deleteSite}
        />
      );
    if (view === "theme")
      return (
        <ThemeEditor
          key={activeSite.id}
          sites={workspace!.sites}
          go={go}
          onWorkspaceChange={applyChange}
          site={activeSite}
          entries={entries}
          media={media}
          onUpload={upload}
          onSave={saveSite}
        />
      );
    if (view === "settings")
      return (
        <Settings
          site={activeSite}
          mode={workspace!.mode}
          onSave={saveSite}
          showDomain={route.filter === "domain"}
          go={go}
        />
      );
    if (view === "media")
      return (
        <MediaLibrary
          assets={media}
          site={activeSite}
          openUpload={route.filter === "upload"}
          upload={upload}
          update={async (id, alt) => {
            applyChange(await api.updateMedia(activeSite.id, id, alt));
            notify("Image details saved");
          }}
          remove={async (id) => {
            applyChange(await api.deleteMedia(activeSite.id, id));
            notify("Image deleted");
          }}
        />
      );
    if (view === "seo")
      return <SeoCenter site={activeSite} entries={entries} go={go} />;
    if (view === "posts" && route.filter === "all-drafts")
      return <DraftList entries={entries} go={go} />;
    const kind = view === "posts" || view === "post-editor" ? "post" : "page";
    const editor = kind === "post" ? "post-editor" : "page-editor";
    if (view === "posts" || view === "pages")
      return (
        <ContentList
          site={activeSite}
          kind={kind}
          entries={
            route.filter === "blog"
              ? entries.filter((e) => e.postKind === "blog")
              : entries
          }
          onCreate={() => go(editor)}
          onEdit={(e) => go(editor, { entry: e.id })}
          onDelete={async (e) => {
            applyChange(await api.deleteEntry(activeSite.id, e.id, e.updatedAt));
            notify("Content deleted");
          }}
        />
      );
    const entry = entries.find((e) => e.id === route.entry && e.type === kind);
    if (route.entry && !entry)
      return (
        <section className="studio-panel empty-panel">
          <h1>Content unavailable</h1>
          <p>This item does not exist on the selected website.</p>
          <button
            className="btn secondary"
            onClick={() => go(kind === "post" ? "posts" : "pages")}
          >
            Return to {kind === "post" ? "posts" : "pages"}
          </button>
        </section>
      );
    return (
      <ContentEditor
        entries={entries}
        key={entry?.id || "new"}
        entry={entry}
        site={activeSite}
        kind={kind}
        media={media}
        onSave={saveEntry}
        onUpload={upload}
        onBack={() => go(kind === "post" ? "posts" : "pages")}
      />
    );
  }
  return (
    <>
      {route.view === "theme" ? (
        renderView()
      ) : (
        <Shell
          workspace={workspace}
          view={route.view}
          entries={entries}
          site={site}
          go={go}
          addSite={openAdd}
        >
          <div key={[site.id, route.view, route.filter].join("/")}>
            {renderView()}
          </div>
        </Shell>
      )}
      {siteModal}
      {status}
    </>
  );
}
