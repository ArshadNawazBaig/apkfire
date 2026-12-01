"use client";
import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Gamepad2 } from "lucide-react";
import { getAppfireOptions } from "@/lib/theme-defaults";
import { canonicalReferenceId } from "@/lib/theme-compatibility";
import {
  siteCategoryNames,
  resolvedCategoryNames,
  categorySources,
} from "@/lib/categories";
import type { AdPlacement, Site } from "@/lib/types";
import {
  ContentLink,
  DirectoryLink,
  type LocalNavigation,
} from "./DirectoryLinks";
import { appTitle, type EntrySummary } from "./paths";

import { referenceOrder } from "./reference-directory";
import { ThemeIcon } from "./ThemeIcon";
import { ReaderImage } from "./ReaderImage";

type CatalogProps = {
  site: Site;
  entries: EntrySummary[];
  navigate?: LocalNavigation;
};
export function categoryNames(site: Site, entries: EntrySummary[]) {
  return siteCategoryNames(
    site,
    entries.filter((entry) => entry.postKind === "app"),
  ).sort((a, b) => a.localeCompare(b));
}

const coordinates: Record<string, string> = {
  Casual: "-8px -200px",
  Education: "-56px -200px",
  Estrategia: "-248px -152px",
  Herramientas: "-200px -296px",
  "Music & Audio": "-296px -56px",
  Personalization: "-296px -200px",
  Fotografía: "-296px -248px",
  Comunicación: "-8px -104px",
  "Música y audio": "-296px -56px",
  Entretenimiento: "-152px -8px",
  Action: "-104px -152px",
  Arcade: "-200px -8px",
  Communication: "-8px -104px",
  Social: "-104px -296px",
  Photography: "-296px -248px",
  Strategy: "-248px -152px",
  Tools: "-200px -296px",
  Games: "-342px -154px",
  Entertainment: "-152px -8px",
  Word: "-8px -248px",
};
const spritePositions = new Map(
  Object.entries(coordinates).map(([name, position]) => [
    name.toLowerCase(),
    position,
  ]),
);
export function CategoryIcon({
  site,
  category,
}: {
  site: Site;
  category: string;
}) {
  const source = categorySources(site.theme.appfire, category)
    .map((name) => spritePositions.get(name.toLowerCase()))
    .find(Boolean);
  return (
    <span
      className="ap-category-icon"
      aria-hidden
      style={{
        backgroundPosition: source || "-342px -199px",
      }}
    />
  );
}

export function CategoryBar({
  site,
  entries,
  navigate,
}: {
  site: Site;
  entries: EntrySummary[];
  navigate?: LocalNavigation;
}) {
  const options = getAppfireOptions(site.theme);
  const picked = options.categories.length
    ? resolvedCategoryNames(options, options.categories)
    : categoryNames(site, entries);
  if (!picked.length) return null;
  return (
    <nav className="ap-category-bar" aria-label="Browse app categories">
      {picked.map((name) => (
        <DirectoryLink
          site={site}
          navigate={navigate}
          key={name}
          target={{ category: name }}
        >
          <CategoryIcon site={site} category={name} />
          {name}
        </DirectoryLink>
      ))}
    </nav>
  );
}

export function AdBanner({
  site,
  placement,
}: {
  site: Site;
  placement: AdPlacement;
}) {
  const ad = getAppfireOptions(site.theme).ads[placement],
    ref = useRef<HTMLElement>(null);
  const [previewMobile, setPreviewMobile] = useState<boolean | null>(null);
  useEffect(() => {
    const frame = ref.current?.closest(".arc-compact");
    if (!frame) return;
    const sync = () =>
      setPreviewMobile(frame.clientWidth <= 640);
    sync();
    const observer = new ResizeObserver(sync);
    observer.observe(frame);
    return () => observer.disconnect();
  }, [ad.desktop, ad.mobile]);
  if (!ad?.desktop && !ad?.mobile) return null;
  const creative = (
    <picture>
      {ad.mobile && (
        <source
          media={
            previewMobile === null
              ? "(max-width: 640px)"
              : previewMobile
                ? "all"
                : "not all"
          }
          srcSet={ad.mobile}
        />
      )}
      <img
        className={!ad.desktop ? "ap-mobile-ad" : undefined}
        src={ad.desktop || ad.mobile}
        alt={ad.alt || "Advertisement"}
      />
    </picture>
  );
  return (
    <aside
      ref={ref}
      className={`ap-ad ap-ad-${placement}`}
      aria-label="Advertisement"
    >
      {ad.url ? (
        <a href={ad.url} target="_blank" rel="noopener sponsored">
          {creative}
        </a>
      ) : (
        creative
      )}
    </aside>
  );
}

export function Ribbon({ site, entry }: { site: Site; entry: EntrySummary }) {
  const o = getAppfireOptions(site.theme);
  const date =
    o.ribbonDate === "updated"
      ? entry.updatedAt
      : entry.publishedAt || entry.createdAt;
  const age = (Date.now() - Date.parse(date)) / 86400000;
  let label =
    age >= 0 && age < 15
      ? o.ribbonDate === "updated"
        ? "Updated"
        : "New"
      : null;
  const referenceId = canonicalReferenceId(entry.id);
  if (o.referenceCatalog && referenceId.startsWith("appfire-"))
    label = referenceOrder.newIds.includes(referenceId)
      ? "New"
      : referenceOrder.updatedIds.includes(referenceId)
        ? "Updated"
        : null;
  return label ? (
    <span className={`ap-ribbon ${label === "New" ? "is-new" : ""}`}>
      {label}
    </span>
  ) : null;
}

export function RatingStars({ rating }: { rating: number }) {
  const score = Math.max(0, Math.min(5, rating));
  return (
    <span
      className="ap-stars"
      role="img"
      aria-label={`${score} out of 5 stars`}
    >
      <span aria-hidden></span>
      <i aria-hidden style={{ width: `${20 * score}%` }}>
        
      </i>
    </span>
  );
}

export function AppCard({
  site,
  entry,
  navigate,
  variant = "tile",
}: {
  site: Site;
  entry: EntrySummary;
  navigate?: LocalNavigation;
  variant?: "tile" | "row" | "widget";
}) {
  const o = getAppfireOptions(site.theme),
    game = entry.game;
  const date =
    o.cardDate === "updated"
      ? entry.updatedAt
      : entry.publishedAt || entry.createdAt;
  return (
    <ContentLink
      site={site}
      entry={entry}
      navigate={navigate}
      className={`ap-app ap-app-${variant}`}
      title={appTitle(entry)}
    >
      <span className="ap-icon-wrap">
        {entry.coverImage ? (
          <ReaderImage
            variant="icon"
            sizes={variant === "tile"
              ? `(max-width: 640px) ${100 / o.mobileColumns}vw, (max-width: 1200px) ${100 / o.desktopColumns}vw, ${Math.ceil(1200 / o.desktopColumns)}px`
              : "60px"}
            className="ap-app-icon"
            src={entry.coverImage}
            width={100}
            height={100}
            alt=""
            loading={o.lazyImages ? "lazy" : "eager"}
          />
        ) : (
          <span className="ap-app-icon ap-icon-empty">
            <Gamepad2 />
          </span>
        )}
        <Ribbon site={site} entry={entry} />
      </span>
      <span className="ap-app-info">
        <strong className="ap-app-title">{appTitle(entry)}</strong>
        {o.showVersion && game?.version && <small>{game.version}</small>}
        {o.showDeveloper && game?.publisher && <small>{game.publisher}</small>}
        {o.showSize && game?.size && <small>{game.size}</small>}
        {o.cardDate !== "none" && date && (
          <small>
            <time dateTime={date}>
              {new Date(date).toLocaleDateString("en", {
                dateStyle: "medium",
                timeZone: "UTC",
              })}
            </time>
          </small>
        )}
        {o.showStars && typeof game?.rating === "number" && (
          <RatingStars rating={game.rating} />
        )}
        {game?.mod && <small className="ap-mod-label">MOD</small>}
      </span>
    </ContentLink>
  );
}

export function AppGrid({ site, entries, navigate }: CatalogProps) {
  return (
    <div
      className={`ap-app-grid${site.theme.layout === "list" ? " ap-list-view" : ""}`}
    >
      {entries.map((entry, index) => (
        <AppCard
          key={entry.id + "-" + index}
          site={site}
          entry={entry}
          navigate={navigate}
          variant={site.theme.layout === "list" ? "row" : "tile"}
        />
      ))}
    </div>
  );
}

export function TopApps({ site, entries, navigate }: CatalogProps) {
  const ref = useRef<HTMLDivElement>(null);
  const o = getAppfireOptions(site.theme);
  const [ends, setEnds] = useState({ start: true, end: false });
  useEffect(() => {
    const rail = ref.current;
    if (!rail) return;
    const update = () => {
      const at = Math.abs(rail.scrollLeft);
      setEnds({
        start: at < 2,
        end: at + rail.clientWidth >= rail.scrollWidth - 2,
      });
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(rail);
    rail.addEventListener("scroll", update, { passive: true });
    return () => {
      observer.disconnect();
      rail.removeEventListener("scroll", update);
    };
  }, [entries.length]);
  function move(direction: number) {
    const el = ref.current;
    if (el)
      el.scrollBy({
        left:
          (getComputedStyle(el).direction === "rtl" ? -1 : 1) *
          direction *
          Math.max(240, el.clientWidth * 0.7),
        behavior: "smooth",
      });
  }
  return (
    <section className="ap-section">
      <h2>{o.labels.topRated}</h2>
      <div className="ap-rail-shell">
        <button
          type="button"
          aria-label="Previous top apps"
          disabled={ends.start}
          onClick={() => move(-1)}
        >
          <ChevronLeft size={17} />
        </button>
        <div ref={ref} className="ap-rail">
          {entries.map((entry) => (
            <AppCard
              key={entry.id}
              site={site}
              entry={entry}
              navigate={navigate}
              variant="row"
            />
          ))}
        </div>
        <button
          type="button"
          aria-label="Next top apps"
          disabled={ends.end}
          onClick={() => move(1)}
        >
          <ChevronRight size={17} />
        </button>
      </div>
    </section>
  );
}

export function BlogGrid({
  site,
  entries,
  navigate,
  archive = false,
}: CatalogProps & { archive?: boolean }) {
  const options = getAppfireOptions(site.theme);
  return (
    <div className={`ap-blog-grid${archive ? " ap-blog-archive" : ""}`}>
      {entries.map((entry) => {
        const date = entry.publishedAt || entry.createdAt,
          formatted = new Intl.DateTimeFormat(archive ? "en-US" : "en-GB", {
            day: "numeric",
            month: archive ? "long" : "short",
            year: "numeric",
            timeZone: "UTC",
          }).format(new Date(date));
        return (
          <article key={entry.id}>
            <ContentLink site={site} entry={entry} navigate={navigate}>
              {entry.coverImage && (
                <img
                  src={entry.coverImage}
                  alt=""
                  loading={options.lazyImages ? "lazy" : "eager"}
                />
              )}
              <div>
                <h3>{entry.title}</h3>
                <small className="ap-blog-meta">
                  <span>
                    <ThemeIcon name="calendar-days" />{" "}
                    <time dateTime={date}>
                      {archive
                        ? formatted
                        : formatted.replace(/ (\d{4})$/, ", $1")}
                    </time>
                  </span>
                  {archive && (
                    <>
                      <span>
                        <ThemeIcon name="user" /> {entry.author}
                      </span>
                      {entry.category && (
                        <span>
                          <ThemeIcon name="folder" /> {entry.category}
                        </span>
                      )}
                    </>
                  )}
                </small>
                <p>{entry.excerpt}</p>
              </div>
            </ContentLink>
          </article>
        );
      })}
    </div>
  );
}

