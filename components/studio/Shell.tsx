"use client";
import { useEffect, useState } from "react";
import {
  Bell,
  ChevronRight,
  ChevronsUpDown,
  Command,
  Globe2,
  Menu,
  PanelLeft,
  Search,
  X,
  FileText,
  Files,
  LogOut,
} from "lucide-react";
import type { Entry, Site, Workspace } from "@/lib/types";
import { SiteSelector } from "./SiteSelector";
import { sitePath } from "@/components/public/paths";
import { Dialog, StudioBrand } from "./UI";
import { navGroups, viewLabel, type Go, type View } from "./navigation";

export function Shell({
  workspace,
  site,
  view,
  entries,
  go,
  children,
  addSite,
}: {
  workspace: Workspace;
  site: Site;
  view: View;
  entries: Entry[];
  go: Go;
  children: React.ReactNode;
  addSite: () => void;
}) {
  const [mobile, setMobile] = useState(false),
    [collapsed, setCollapsed] = useState(false);
  const [dialog, setDialog] = useState<
      "search" | "activity" | "account" | null
    >(null),
    [search, setSearch] = useState("");
  const navigate: Go = (v, o) => {
    go(v, o);
    setMobile(false);
    setDialog(null);
  };
  const recent = [...entries].sort((a, b) =>
    b.updatedAt.localeCompare(a.updatedAt),
  );
  const name = workspace.user?.name || "Local editor";
  const googleSignIn = workspace.googleSignIn || workspace.mode === "connected";
  const isSuperAdmin = workspace.mode === "connected" && workspace.user?.isSuperAdmin === true;
  const groups = navGroups.map((group) => ({
    ...group,
    links: group.links.filter((link) => link.key !== "users" || isSuperAdmin),
  }));
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.defaultPrevented) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearch("");
        setDialog((x) => (x === "search" ? null : "search"));
      } else if (e.key === "Escape") setMobile(false);
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  const navMatch = (v: string) =>
    view === v ||
    (view === "post-editor" && v === "posts") ||
    (view === "page-editor" && v === "pages");
  const searchResults = recent
    .filter((e) =>
      (e.title + " " + e.category).toLowerCase().includes(search.toLowerCase()),
    )
    .slice(0, 7);
  return (
    <div
      className={
        "studio-shell" +
        (collapsed ? " collapsed" : "") +
        (mobile ? " mobile-nav" : "")
      }
    >
      {mobile && (
        <button
          className="sidebar-scrim"
          aria-label="Close navigation"
          onClick={() => setMobile(false)}
        />
      )}
      <aside id="workspace-sidebar" className="studio-sidebar">
        <div className="sidebar-top">
          <button
            className="brand-home"
            onClick={() => navigate("overview")}
            aria-label="ArcadePress overview"
          >
            <StudioBrand />
          </button>
          <button
            className="icon-button mobile-close"
            aria-label="Close navigation"
            onClick={() => setMobile(false)}
          >
            <X size={18} />
          </button>
        </div>
        <SiteSelector
          site={site}
          sites={workspace.sites}
          choose={(id) => navigate("overview", { site: id })}
          add={() => {
            setMobile(false);
            addSite();
          }}
        />
        <nav className="studio-nav">
          {groups.map((group) => (
            <section key={group.label}>
              <h2>{group.label}</h2>
              {group.links.map(({ key, label, Icon }) => (
                <button
                  key={key}
                  aria-current={navMatch(key) ? "page" : undefined}
                  onClick={() => navigate(key)}
                  className={navMatch(key) ? "is-active" : ""}
                >
                  <Icon size={18} strokeWidth={1.75} />
                  <span>{label}</span>
                  {key === "sites" && <small>{workspace.sites.length}</small>}
                </button>
              ))}
            </section>
          ))}
        </nav>
        <div className="sidebar-end">
          <div className="local-indicator">
            <i />
            {workspace.mode === "local"
              ? "Local workspace"
              : "Connected workspace"}
          </div>
          <button
            className="studio-profile"
            onClick={() => setDialog("account")}
          >
            <span className="profile-avatar">
              {name.charAt(0).toUpperCase()}
            </span>
            <span>
              <strong>{name}</strong>
              <small>{isSuperAdmin ? "Super admin" : "Administrator"}</small>
            </span>
            <ChevronsUpDown size={15} />
          </button>
        </div>
      </aside>
      <div className="studio-canvas">
        <header className="studio-topbar">
          <div className="breadcrumbs">
            <button
              className="icon-button desktop-toggle"
              aria-label={collapsed ? "Show sidebar" : "Hide sidebar"}
              aria-controls="workspace-sidebar"
              aria-expanded={!collapsed}
              onClick={() => setCollapsed(!collapsed)}
            >
              <PanelLeft size={18} />
            </button>
            <button
              className="icon-button mobile-toggle"
              aria-label="Open navigation"
              aria-controls="workspace-sidebar"
              aria-expanded={mobile}
              onClick={() => setMobile(true)}
            >
              <Menu size={20} />
            </button>
            <i />
            <span>Workspace</span>
            <ChevronRight size={13} />
            <b>{viewLabel(view)}</b>
          </div>
          <div className="top-actions">
            <a
              className="studio-reader-link"
              href={sitePath(site)}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="View website"
              title="View website"
            >
              <Globe2 size={16} aria-hidden />
              <span>View website</span>
            </a>
            <button
              className="search-trigger"
              aria-label="Search workspace"
              title="Search workspace"
              onClick={() => {
                setSearch("");
                setDialog("search");
              }}
            >
              <Search size={15} />
              <span>Search workspace</span>
              <kbd>
                <Command size={10} /> K
              </kbd>
            </button>
            <div className="top-divider" />
            <button
              className="icon-button activity-trigger"
              title="Recent activity"
              aria-label="Recent activity"
              onClick={() => setDialog("activity")}
            >
              <Bell size={19} />
            </button>
          </div>
        </header>
        <main id="studio-main" className="studio-main">
          {children}
        </main>
      </div>
      {dialog === "search" && (
        <Dialog title="Search workspace" onClose={() => setDialog(null)}>
          <div className="search-input">
            <Search size={17} />
            <input
              autoFocus
              placeholder="Find a page, post, or tool…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div className="search-results">
            {groups
              .flatMap((g) => [...g.links])
              .filter((v) =>
                v.label.toLowerCase().includes(search.toLowerCase()),
              )
              .slice(0, search ? 4 : 2)
              .map((v) => (
                <button key={v.key} onClick={() => navigate(v.key)}>
                  <v.Icon size={17} />
                  <span>{v.label}</span>
                  <small>Tool</small>
                </button>
              ))}
            {searchResults.map((e) => (
              <button
                key={e.id}
                onClick={() =>
                  navigate(e.type === "post" ? "post-editor" : "page-editor", {
                    entry: e.id,
                  })
                }
              >
                {e.type === "post" ? (
                  <FileText size={17} />
                ) : (
                  <Files size={17} />
                )}
                <span>{e.title}</span>
                <small>{e.type}</small>
              </button>
            ))}
            {!searchResults.length &&
              !groups.some((g) =>
                g.links.some((v) =>
                  v.label.toLowerCase().includes(search.toLowerCase()),
                ),
              ) && <p>No results for “{search}”.</p>}
          </div>
        </Dialog>
      )}
      {dialog === "activity" && (
        <Dialog title="Recent activity" onClose={() => setDialog(null)}>
          <p className="dialog-desc">Latest content updates on {site.name}.</p>
          <div className="search-results">
            {recent.slice(0, 8).map((e) => (
              <button
                key={e.id}
                onClick={() =>
                  navigate(e.type === "post" ? "post-editor" : "page-editor", {
                    entry: e.id,
                  })
                }
              >
                <FileText size={17} />
                <span>{e.title}</span>
                <small>
                  {new Date(e.updatedAt).toLocaleDateString(undefined, {
                    month: "short",
                    day: "numeric",
                  })}
                </small>
              </button>
            ))}
            {!recent.length && (
              <p>Your first content update will appear here.</p>
            )}
          </div>
        </Dialog>
      )}
      {dialog === "account" && (
        <Dialog title="Workspace account" onClose={() => setDialog(null)}>
          <div className="account-detail">
            <div className="profile-avatar">{name.charAt(0)}</div>
            <div>
              <strong>{name}</strong>
              <p>{workspace.user?.email || "Local workspace administrator"}</p>
            </div>
          </div>
          <p className="dialog-desc">
            {googleSignIn
              ? "You are signed in with your Google account."
              : "You are editing the local workspace on this computer."}
          </p>
          {googleSignIn && (
            <form action="/auth/signout" method="post">
              <button className="btn secondary">
                <LogOut size={16} />
                Sign out
              </button>
            </form>
          )}
        </Dialog>
      )}
    </div>
  );
}
