"use client";
import { useState, useEffect, useRef } from "react";
import {
  CalendarDays,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  FilePenLine,
  Files,
  FileText,
  Globe2,
  Image as ImageIcon,
  Layers,
  LayoutPanelTop,
  Palette,
  PencilLine,
  Plus,
  SlidersHorizontal,
  Upload,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { Entry, MediaAsset, Site } from "@/lib/types";
import { Dialog, StatusPill } from "./UI";
import type { Go } from "./navigation";

function CreateButton({ go }: { go: Go }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", key);
    };
  }, [open]);
  const create = (kind: "post-editor" | "page-editor") => {
    go(kind);
    setOpen(false);
  };
  return (
    <div className="create-wrap" ref={ref}>
      <button
        className="btn primary"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <Plus size={17} />
        Create new
        <ChevronDown size={14} />
      </button>
      {open && (
        <div className="floating-menu create-menu">
          <button onClick={() => create("post-editor")}>
            <FilePenLine size={17} />
            New post
          </button>
          <button onClick={() => create("page-editor")}>
            <Files size={17} />
            New page
          </button>
        </div>
      )}
    </div>
  );
}
function SiteBanner({ site, go }: { site: Site; go: Go }) {
  return (
    <section className="site-banner" aria-label="Active website">
      <div className="banner-content">
        <div className="banner-label">
          <i />
          Active website
        </div>
        <h2>{site.name}</h2>
        <div className="banner-domain">
          <Globe2 size={14} />
          {site.domain || site.slug}
        </div>
        <div className="banner-buttons">
          <a
            className="banner-view"
            href={"/sites/" + site.slug}
            target="_blank"
            rel="noreferrer"
          >
            View website
            <ExternalLink size={13} />
          </a>
          <button onClick={() => go("theme")}>
            <SlidersHorizontal size={14} />
            Customize theme
          </button>
        </div>
      </div>
    </section>
  );
}
const formatDate = (date: string) =>
  new Intl.DateTimeFormat("en", { month: "short", day: "numeric" }).format(
    new Date(date),
  );
function MiniChart({ dates, label }: { dates: string[]; label: string }) {
  const end = new Date();
  end.setHours(23, 59, 59, 999);
  const days = Array.from(
    { length: 12 },
    (_, i) =>
      dates.filter((date) => {
        const day = Math.floor((end.getTime() - Date.parse(date)) / 86400000);
        return day === 11 - i;
      }).length,
  );
  const peak = Math.max(1, ...days);
  return (
    <span
      className="mini-chart"
      role="img"
      aria-label={
        label +
        " • " +
        days.reduce((a, b) => a + b, 0) +
        " added in the last 12 days"
      }
      title="Activity over the last 12 days"
    >
      {days.map((n, i) => (
        <i
          key={i}
          className={n ? "has-data" : ""}
          style={{ height: 3 + Math.round((n / peak) * 22) + "px" }}
        />
      ))}
    </span>
  );
}
function Metric({
  label,
  items,
  Icon,
  tint,
  go,
}: {
  label: string;
  items: string[];
  Icon: LucideIcon;
  tint: string;
  go: () => void;
}) {
  return (
    <button className={"metric " + tint} onClick={go}>
      <div className="metric-top">
        <span className="metric-icon">
          <Icon size={18} strokeWidth={1.8} />
        </span>
        <span>{label}</span>
      </div>
      <div className="metric-bottom">
        <strong>{items.length}</strong>
        <MiniChart dates={items} label={label} />
      </div>
    </button>
  );
}
function ContentRows({
  entries,
  edit,
}: {
  entries: Entry[];
  edit: (entry: Entry) => void;
}) {
  return (
    <div className="recent-table">
      <div className="content-columns content-table-head">
        <span>Content</span>
        <span>Status</span>
        <span>Updated</span>
      </div>
      {entries.map((e) => (
        <button
          className="content-columns content-table-row"
          key={e.id}
          onClick={() => edit(e)}
        >
          <span className="content-name">
            {e.coverImage ? (
              <img src={e.coverImage} alt="" loading="lazy" />
            ) : (
              <span className="row-placeholder">
                <Files size={19} />
              </span>
            )}
            <span>
              <strong>{e.title}</strong>
              <small>
                {e.type === "post" ? "Post" : "Page"}
                <i /> {e.category || "General"}
              </small>
            </span>
          </span>
          <span>
            <StatusPill status={e.status} />
          </span>
          <span className="updated-cell">{formatDate(e.updatedAt)}</span>
        </button>
      ))}
      {!entries.length && (
        <div className="inner-empty">
          Create a post or page to start your content library.
        </div>
      )}
    </div>
  );
}
function RecentContent({ entries, go }: { entries: Entry[]; go: Go }) {
  const [all, setAll] = useState(false);
  const sorted = [...entries].sort((a, b) =>
    b.updatedAt.localeCompare(a.updatedAt),
  );
  const edit = (e: Entry) => {
    setAll(false);
    go(e.type === "post" ? "post-editor" : "page-editor", { entry: e.id });
  };
  return (
    <section className="studio-panel recent-panel">
      <div className="panel-title">
        <h2>Recent content</h2>
        <button className="text-button" onClick={() => setAll(true)}>
          View all
          <ChevronRight size={14} />
        </button>
      </div>
      <ContentRows entries={sorted.slice(0, 5)} edit={edit} />
      {all && (
        <Dialog wide title="All content" onClose={() => setAll(false)}>
          <ContentRows entries={sorted} edit={edit} />
        </Dialog>
      )}
    </section>
  );
}
function QuickActions({ go }: { go: Go }) {
  const rows = [
    {
      title: "Write a post",
      sub: "Open the writing editor",
      Icon: FilePenLine,
      tint: "peach",
      action: () => go("post-editor"),
    },
    {
      title: "Create a page",
      sub: "Build a new site page",
      Icon: LayoutPanelTop,
      tint: "violet",
      action: () => go("page-editor"),
    },
    {
      title: "Upload media",
      sub: "Add images to your library",
      Icon: Upload,
      tint: "blue",
      action: () => go("media", { filter: "upload" }),
    },
    {
      title: "Customize theme",
      sub: "Edit your site’s appearance",
      Icon: Palette,
      tint: "mint",
      action: () => go("theme"),
    },
  ];
  return (
    <section className="studio-panel quick-panel">
      <div className="panel-title">
        <h2>Quick actions</h2>
      </div>
      <div className="quick-rows">
        {rows.map(({ title, sub, Icon, tint, action }) => (
          <button key={title} className="quick-row" onClick={action}>
            <span className={"quick-icon " + tint}>
              <Icon size={18} strokeWidth={1.8} />
            </span>
            <span>
              <strong>{title}</strong>
              <small>{sub}</small>
            </span>
            <ChevronRight size={15} />
          </button>
        ))}
      </div>
    </section>
  );
}
export function Overview({
  site,
  entries,
  media,
  go,
}: {
  site: Site;
  entries: Entry[];
  media: MediaAsset[];
  go: Go;
}) {
  const metricDates = (filter: (e: Entry) => boolean) =>
    entries.filter(filter).map((e) => e.createdAt);
  const date = new Intl.DateTimeFormat("en", {
    weekday: "long",
    month: "long",
    day: "numeric",
    timeZone: "Asia/Karachi",
  }).format(new Date());
  return (
    <div className="overview-screen">
      <div className="overview-heading">
        <div>
          <div className="overview-date">
            <CalendarDays size={13} />
            {date}
          </div>
          <h1>Workspace overview</h1>
          <p>Manage your gaming content and websites in one place.</p>
        </div>
        <CreateButton go={go} />
      </div>
      <SiteBanner site={site} go={go} />
      <div className="metric-grid">
        <Metric
          label="Total posts"
          Icon={FileText}
          tint="peach"
          items={metricDates((e) => e.type === "post")}
          go={() => go("posts")}
        />
        <Metric
          label="Pages"
          Icon={Layers}
          tint="violet"
          items={metricDates((e) => e.type === "page")}
          go={() => go("pages")}
        />
        <Metric
          label="Media assets"
          Icon={ImageIcon}
          tint="blue"
          items={media.map((m) => m.createdAt)}
          go={() => go("media")}
        />
        <Metric
          label="Drafts"
          Icon={PencilLine}
          tint="amber"
          items={metricDates((e) => e.status === "draft")}
          go={() => go("posts", { filter: "all-drafts" })}
        />
      </div>
      <div className="overview-lower">
        <RecentContent entries={entries} go={go} />
        <QuickActions go={go} />
      </div>
    </div>
  );
}
