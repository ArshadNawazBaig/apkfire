"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import {
  ArrowLeftRight,
  ChevronDown,
  Gamepad2,
  Home,
  Menu,
  Rss,
} from "lucide-react";
import { getAppfireOptions } from "@/lib/theme-defaults";
import { themeSectionEnabled } from "@/lib/theme-sections";
import { themeFontFamily } from "@/lib/theme-font";
import { themeContainerCss, themeContentWidth, themePageGutter } from "@/lib/theme-layout";
import type { AppfireOptions, Site } from "@/lib/types";
import {
  DirectoryLink,
  ContentLink,
  type LocalNavigation,
} from "./DirectoryLinks";
import { DirectorySearch } from "./DirectorySearch";
import { ReaderAppearanceScript } from "./ReaderAppearanceScript";
import { categoryNames, CategoryIcon } from "./DirectoryWidgets";
import { CustomMenu } from "./CustomMenu";
import { SocialLinks } from "./DirectoryHero";
import type { DirectoryTarget, EntrySummary } from "./paths";
import "@/styles/public.css";
import "@/styles/public-home.css";
import "@/styles/public-reference.css";
import { referenceMenu } from "./reference-directory";
import { SiteFooter, BackToTop } from "./SiteFooter";
import { ThemeIcon } from "./ThemeIcon";

export {
  DirectoryLink,
  ContentLink,
  type LocalNavigation,
} from "./DirectoryLinks";

type FrameProps = {
  site: Site;
  entries: EntrySummary[];
  pages: EntrySummary[];
  navigate?: LocalNavigation;
};
function Brand({ site, navigate }: { site: Site; navigate?: LocalNavigation }) {
  const o = getAppfireOptions(site.theme);
  return (
    <ContentLink site={site} navigate={navigate} className="ap-wordmark">
      {o.logo ? <img src={o.logo} alt={site.name} /> : site.name}
    </ContentLink>
  );
}
function siteMenu(options: AppfireOptions, location: "header" | "mobile") {
  const saved = options.menus[location];
  if (saved.length || !options.referenceCatalog) return saved;
  return referenceMenu(location).flatMap((item) => {
    if (item.id !== "blog") return [item];
    return themeSectionEnabled(options, "blog")
      ? [{ ...item, label: options.labels.blog }]
      : [];
  });
}
function NavItems({
  site,
  entries,
  navigate,
  target,
  rtl,
  toggleDirection,
  drawer = false,
}: FrameProps & {
  target?: DirectoryTarget;
  drawer?: boolean;
  rtl: boolean;
  toggleDirection: () => void;
}) {
  const o = getAppfireOptions(site.theme);
  const items = siteMenu(o, "header");
  if (items.length)
    return (
      <CustomMenu
        site={site}
        items={items}
        drawer={drawer}
        onDirection={toggleDirection}
        rtl={rtl}
        entries={entries}
        navigate={navigate}
        target={target}
        collapseHeader={!drawer}
      />
    );
  const categories = categoryNames(site, entries);
  const first = categories.includes("Social") ? "Social" : categories[0];
  return (
    <>
      <DirectoryLink
        site={site}
        navigate={navigate}
        current={
          !!target &&
          !target.q &&
          !target.section &&
          !target.category &&
          !target.tag &&
          !target.developer
        }
      >
        Home
      </DirectoryLink>
      <DirectoryLink
        site={site}
        navigate={navigate}
        target={{ section: "games" }}
        current={target?.section === "games"}
      >
        Games
      </DirectoryLink>
      {first && (
        <DirectoryLink
          site={site}
          navigate={navigate}
          target={{ category: first }}
          current={target?.category === first}
        >
          {first}
        </DirectoryLink>
      )}
      {categories.length > 1 && (
        <details className="ap-nav-details">
          <summary>
            More categories <ChevronDown size={13} />
          </summary>
          <div>
            {categories.map((name) => (
              <DirectoryLink
                key={name}
                site={site}
                navigate={navigate}
                target={{ category: name }}
              >
                <CategoryIcon site={site} category={name} />
                {name}
              </DirectoryLink>
            ))}
          </div>
        </details>
      )}
      {themeSectionEnabled(o, "blog") && (
        <DirectoryLink
          site={site}
          navigate={navigate}
          target={{ section: "blog" }}
          current={target?.section === "blog"}
        >
          {o.labels.blog}
        </DirectoryLink>
      )}
      <button
        type="button"
        aria-label="Toggle reading direction"
        aria-pressed={rtl}
        onClick={toggleDirection}
      >
        {rtl ? "LTR" : "RTL"}
      </button>
    </>
  );
}
export function SiteFrame({
  site,
  pages,
  entries = pages,
  searchEntries,
  searchTarget,
  navigate,
  children,
  compact = false,
  home = false,
  hasHero = false,
  target,
}: {
  site: Site;
  pages: EntrySummary[];
  entries?: EntrySummary[];
  searchEntries: EntrySummary[] | null;
  searchTarget: DirectoryTarget;
  navigate?: LocalNavigation;
  children: ReactNode;
  compact?: boolean;
  home?: boolean;
  hasHero?: boolean;
  target?: DirectoryTarget;
}) {
  const o = getAppfireOptions(site.theme);
  const showHeaderMenu = o.showHeaderMenu !== false;
  const [preference, setPreference] = useState<"light" | "dark" | null>(null),
    [systemDark, setSystemDark] = useState(false),
    [rtl, setRtl] = useState(false),
    [menu, setMenu] = useState(false);
  const headerRow = useRef<HTMLDivElement>(null);
  const drawerId = useId();
  const drawerRef = useRef<HTMLDivElement>(null);
  const menuOpener = useRef<HTMLButtonElement | null>(null);
  const [overflowMenu, setOverflowMenu] = useState<boolean | null>(null);
  useLayoutEffect(() => {
    const row = headerRow.current;
    const nav = row?.querySelector<HTMLElement>(".ap-main-nav");
    if (!row || !nav) {
      setMenu(false);
      return;
    }
    function measure() {
      if (!row || !nav) return;
      const navStyle = getComputedStyle(nav);
      if (navStyle.display === "none") return; // The mobile layout already uses its drawer.
      const rowStyle = getComputedStyle(row);
      const pixels = (value: string) => parseFloat(value) || 0;
      const items = Array.from(nav.children) as HTMLElement[];
      const others = Array.from(row.children).filter((item) =>
        item !== nav && !item.classList.contains("ap-mobile-trigger"),
      ) as HTMLElement[];
      // Layout pixels also work inside the scaled Theme Studio preview.
      const links = items.reduce((sum, item) => sum + item.offsetWidth, 0)
        + Math.max(0, items.length - 1) * pixels(navStyle.columnGap);
      const controls = others.reduce((sum, item) => {
        const style = getComputedStyle(item);
        const width = item.classList.contains("ap-search") ? 140 : item.offsetWidth;
        return sum + width + pixels(style.marginInlineStart) + pixels(style.marginInlineEnd);
      }, 0);
      const required = links + controls + others.length * pixels(rowStyle.columnGap)
        + pixels(rowStyle.paddingInlineStart) + pixels(rowStyle.paddingInlineEnd);
      const cramped = required > row.clientWidth;
      setOverflowMenu(cramped);
      if (!cramped) setMenu(false);
    }
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(row);
    for (const item of [...row.children, ...nav.children]) observer.observe(item);
    return () => observer.disconnect();
  }, [site.theme]);
  const storageKey = "arcadepress-appearance-" + site.id;
  useLayoutEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    function syncSystemMode() {
      setSystemDark(mq.matches);
    }
    syncSystemMode();
    mq.addEventListener("change", syncSystemMode);
    function readPreference() {
      try {
        const saved = localStorage.getItem(storageKey);
        setPreference(saved === "dark" || saved === "light" ? saved : null);
        setRtl(localStorage.getItem(storageKey + "-rtl") === "true");
      } catch {}
    }
    function restorePage(event: PageTransitionEvent) {
      if (event.persisted) {
        syncSystemMode();
        readPreference();
      }
    }
    function storageChanged(event: StorageEvent) {
      if (event.key === storageKey || event.key === null) readPreference();
    }
    if (!compact) {
      readPreference();
      window.addEventListener("pageshow", restorePage);
      window.addEventListener("storage", storageChanged);
    }
    return () => {
      mq.removeEventListener("change", syncSystemMode);
      window.removeEventListener("pageshow", restorePage);
      window.removeEventListener("storage", storageChanged);
    };
  }, [compact, storageKey]);
  function toggleMenu(button: HTMLButtonElement) {
    if (!menu) {
      menuOpener.current = button;
      const header = headerRow.current?.parentElement;
      if (header && !header.contains(button) && header.getBoundingClientRect().top < 0)
        header.scrollIntoView({ block: "start", behavior: "instant" });
    }
    setMenu(!menu);
  }
  function dismissMenu() {
    setMenu(false);
    menuOpener.current?.focus({ preventScroll: true });
  }
  useLayoutEffect(() => {
    if (menu) drawerRef.current?.querySelector<HTMLElement>("a, button, summary")?.focus({ preventScroll: true });
  }, [menu]);
  useEffect(() => {
    if (!menu) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        dismissMenu();
      }
    };
    const outside = (event: Event) => {
      const target = event.target;
      if (!(target instanceof Element) || drawerRef.current?.contains(target)) return;
      if (target.closest('[aria-controls]')?.getAttribute("aria-controls") === drawerId || target.closest(".ap-drawer-scrim")) return;
      setMenu(false);
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
    };
  }, [menu, drawerId]);
  const mode =
    (o.allowModeSwitch && preference) ||
    (o.colorMode === "system" ? (systemDark ? "dark" : "light") : o.colorMode);
  function switchMode() {
    const next = mode === "dark" ? "light" : "dark";
    setPreference(next);
    if (!compact)
      try {
        localStorage.setItem(storageKey, next);
      } catch {}
  }
  function switchDir() {
    setRtl(!rtl);
    if (!compact)
      try {
        localStorage.setItem(storageKey + "-rtl", String(!rtl));
      } catch {}
  }
  const defaultDark = site.theme.background.toLowerCase() === "#1d222d",
    defaultInk = site.theme.foreground.toLowerCase() === "#d8d2d2";
  const containerCss = themeContainerCss(o.width, "reader");
  const style = {
    "--arc-accent": site.theme.accent,
    "--arc-site-paper": site.theme.background,
    "--arc-site-ink": site.theme.foreground,
    "--arc-light-paper": defaultDark ? "#f5f5f5" : site.theme.background,
    "--arc-light-ink": defaultInk ? "#333333" : site.theme.foreground,
    "--arc-heading": themeFontFamily(site.theme.headingFont),
    "--arc-body": themeFontFamily(site.theme.bodyFont),
    "--arc-radius": o.rounded ? (o.referenceCatalog ? "20px" : "18px") : "0px",
    "--arc-content-width": themeContentWidth(o.width),
    "--arc-page-gutter": themePageGutter,
    "--arc-columns": o.desktopColumns,
    "--arc-mobile-columns": o.mobileColumns,
    "--arc-stars": o.starColor,
    "--arc-updated": o.updatedColor,
    "--arc-new": o.newColor,
    "--arc-mod": o.modColor,
    "--arc-download": o.downloadColor,
  } as CSSProperties;
  const common = { site, pages, entries, navigate },
    navProps = { ...common, target, rtl, toggleDirection: switchDir };
  const mobileItems = siteMenu(o, "mobile");
  const search = searchEntries !== null && themeSectionEnabled(o, "search") && (
    <DirectorySearch
      key={target?.q ?? ""}
      site={site}
      entries={searchEntries}
      searchTarget={searchTarget}
      navigate={navigate}
      value={target?.q}
    />
  );
  return (
    <div
      id="ap-page-top"
      className={`arc-theme ap-site${overflowMenu === null ? " ap-nav-pending" : overflowMenu ? " ap-overflow-menu" : ""}${o.referenceCatalog ? " ap-reference" : ""}${compact ? " arc-compact" : ""}${o.rounded ? " ap-round" : ""}${o.borders ? "" : " ap-borderless"}${o.twoLineTitles ? " ap-two-titles" : ""}${o.mobileMenu ? " ap-has-bottom" : ""}`}
      data-mode={mode}
      data-page-width={o.width}
      data-appearance={o.colorMode}
      suppressHydrationWarning
      dir={rtl ? "rtl" : "ltr"}
      style={style}
    >
      {containerCss && <style>{containerCss}</style>}
      {!compact && (o.allowModeSwitch || o.colorMode === "system") && (
        <ReaderAppearanceScript storageKey={o.allowModeSwitch ? storageKey : undefined} />
      )}
      <header className={`ap-masthead${o.fixedHeader ? " ap-sticky" : ""}`}>
        <div ref={headerRow} className="ap-header-inner">
          <Brand site={site} navigate={navigate} />
          {home && o.headerSearch && search}
          {showHeaderMenu && (
            <nav className="ap-main-nav" aria-label="Main navigation">
              <NavItems {...navProps} />
            </nav>
          )}
          {o.allowModeSwitch && (
            <button
              className="ap-mode"
              type="button"
              onClick={switchMode}
              aria-label={`Switch to ${mode === "dark" ? "light" : "dark"} mode`}
              aria-pressed={mode === "dark"}
            >
              <span>
                <ThemeIcon name="moon" className="ap-mode-moon" />
                <ThemeIcon name="sun" className="ap-mode-sun" />
              </span>
            </button>
          )}
          {showHeaderMenu && (
            <button
              className="ap-mobile-trigger"
              type="button"
              aria-label={menu ? "Close site menu" : "Open site menu"}
              aria-expanded={menu}
              aria-controls={menu ? drawerId : undefined}
              onClick={(event) => toggleMenu(event.currentTarget)}
            >
              <ThemeIcon name={menu ? "xmark" : "bars"} />
            </button>
          )}
        </div>
        {!home && o.headerSearch && search && (
          <div className="ap-page-search ap-header-search">{search}</div>
        )}
        {showHeaderMenu && menu && (
          <button className="ap-drawer-scrim" type="button" tabIndex={-1} aria-label="Close navigation drawer" onClick={dismissMenu} />
        )}
        {showHeaderMenu && menu && (
          <div className="ap-mobile-drawer" ref={drawerRef} id={drawerId}>
            <nav
              aria-label="Mobile site navigation"
              onClick={(e) => {
                if ((e.target as Element).closest("a")) setMenu(false);
              }}
            >
              <NavItems {...navProps} drawer />
              {!o.referenceCatalog &&
                pages.map((page) => (
                  <ContentLink
                    key={page.id}
                    site={site}
                    entry={page}
                    navigate={navigate}
                  >
                    {page.title}
                  </ContentLink>
                ))}
            </nav>
            {o.referenceCatalog && <SocialLinks site={site} />}
          </div>
        )}
      </header>
      <div className="ap-page">
        {!o.headerSearch && !hasHero && search && (
          <div className={home ? "ap-page-search ap-home-search-row" : "ap-page-search"}>{search}</div>
        )}
        {children}
      </div>
      <SiteFooter {...common} rtl={rtl} onDirection={switchDir} />
      {o.mobileMenu && (
        <nav className="ap-bottom-nav" aria-label="Mobile shortcuts">
          {mobileItems.length ? (
            <CustomMenu
              site={site}
              items={mobileItems}
              onDirection={switchDir}
              rtl={rtl}
              entries={entries}
              navigate={navigate}
              target={target}
              icons
            />
          ) : (
            <>
              <DirectoryLink
                site={site}
                navigate={navigate}
                current={
                  !!target &&
                  !target.q &&
                  !target.section &&
                  !target.category &&
                  !target.tag &&
                  !target.developer
                }
              >
                <Home />
                <span>Home</span>
              </DirectoryLink>
              <DirectoryLink
                site={site}
                navigate={navigate}
                target={{ section: "games" }}
                current={target?.section === "games"}
              >
                <Gamepad2 />
                <span>Games</span>
              </DirectoryLink>
              {themeSectionEnabled(o, "blog") && (
                <DirectoryLink
                  site={site}
                  navigate={navigate}
                  target={{ section: "blog" }}
                  current={target?.section === "blog"}
                >
                  <Rss />
                  <span>{o.labels.blog}</span>
                </DirectoryLink>
              )}
              <button type="button" onClick={switchDir}>
                <ArrowLeftRight />
                <span>{rtl ? "LTR" : "RTL"}</span>
              </button>
            </>
          )}
          {showHeaderMenu && !o.referenceCatalog && (
            <button
              type="button"
              onClick={(event) => toggleMenu(event.currentTarget)}
              aria-expanded={menu}
              aria-controls={menu ? drawerId : undefined}
            >
              <Menu />
              <span>Menu</span>
            </button>
          )}
        </nav>
      )}
      {o.referenceCatalog && <BackToTop compact={compact} />}
    </div>
  );
}
