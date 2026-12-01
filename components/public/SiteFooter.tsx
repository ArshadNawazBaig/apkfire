"use client";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { ChevronUp } from "lucide-react";
import type { Site } from "@/lib/types";
import { getAppfireOptions } from "@/lib/theme-defaults";
import { footerColumnTitle, footerCredit, getFooterColumns } from "@/lib/footer";
import { footerMenuItems } from "./footer-menu";
import { MenuAnchor } from "./CustomMenu";
import { categoryMenuItems } from "./category-menu";
import { ContentLink, DirectoryLink, type LocalNavigation } from "./DirectoryLinks";
import { SocialLinks } from "./DirectoryHero";
import { AdBanner, AppCard, CategoryIcon } from "./DirectoryWidgets";
import { footerApps, footerCategories } from "./footer-data";
import type { EntrySummary } from "./paths";
import { ThemeIcon } from "./ThemeIcon";

export function BackToTop({ compact }: { compact: boolean }) {
  const button = useRef<HTMLButtonElement>(null),
    [shown, setShown] = useState(false);
  useEffect(() => {
    if (compact) return;
    const sync = () => setShown(window.scrollY > 300);
    sync();
    window.addEventListener("scroll", sync, { passive: true });
    return () => window.removeEventListener("scroll", sync);
  }, [compact]);
  return (
    <button
      ref={button}
      className="ap-back-top"
      aria-label="Back to top"
      type="button"
      hidden={!shown}
      onClick={() =>
        window.scrollTo({
          top: 0,
          behavior: window.matchMedia("(prefers-reduced-motion: reduce)")
            .matches
            ? "instant"
            : "smooth",
        })
      }
    >
      <ThemeIcon name="angle-up" />
    </button>
  );
}

interface Props {
  site: Site;
  entries: EntrySummary[];
  pages: EntrySummary[];
  navigate?: LocalNavigation;
  rtl: boolean;
  onDirection: () => void;
}

function FooterCredit({ prefix, label, url }: ReturnType<typeof footerCredit>) {
  return (
    <span className="ap-footer-credit-text">
      {prefix}{url ? <a href={url} target="_blank" rel="noopener noreferrer">{label}</a> : label}
    </span>
  );
}

export function SiteFooter(props: Props) {
  const { site, entries, navigate } = props;
  const options = getAppfireOptions(site.theme);
  const reference = options.referenceCatalog;
  const columns = getFooterColumns(options);
  const items = options.showFooterLinks === false ? [] : categoryMenuItems(site, entries, footerMenuItems(options, props.pages));
  const links = items.length ? items.map((item) => <MenuAnchor {...props} key={item.id} item={item} />) : null;
  const apps = entries.filter((entry) =>
    entry.siteId === site.id && entry.status === "published" && entry.type === "post" && entry.postKind === "app"
  );
  const logo = options.showFooterLogo !== false && (options.footerLogo || options.logo);
  const sections = columns.map((column) => {
    const title = footerColumnTitle(column, options, site.name);
    let body: ReactNode;
    switch (column.kind) {
      case "latest":
      case "mostViewed":
      case "selectedApps": {
        const cards = footerApps(apps, column, options);
        if (!cards.length) return null;
        body = cards.map((entry) => (
          <AppCard key={entry.id} site={site} entry={entry} navigate={navigate} variant="widget" />
        ));
        break;
      }
      case "categories": {
        const names = footerCategories(site, apps, column);
        if (!names.length) return null;
        body = (
          <nav className={reference ? "ap-widget-cats" : "ap-footer-links"} aria-label="Footer categories">
            {names.map((category) => (
              <DirectoryLink key={category} site={site} navigate={navigate} target={{ category }}>
                {reference && <CategoryIcon site={site} category={category} />}
                {category}
              </DirectoryLink>
            ))}
          </nav>
        );
        break;
      }
      case "links":
        if (!links) return null;
        body = <nav className="ap-footer-links" aria-label="Footer navigation">{links}</nav>;
        break;
      case "about": {
        const description = column.text ?? site.description;
        return (
          <section key={column.kind} className="ap-footer-about">
            {(reference || column.title?.trim()) && <h2>{title}</h2>}
            {!reference && (logo || !column.title?.trim()) && (
              <ContentLink site={site} navigate={navigate} className="ap-wordmark">
                {logo ? <img src={logo} alt={site.name} /> : site.name}
              </ContentLink>
            )}
            {description && <p>{description}</p>}
            <SocialLinks site={site} />
          </section>
        );
      }
      case "text":
        if (!column.text?.trim()) return null;
        body = <p className="ap-footer-copy">{column.text}</p>;
        break;
    }
    return <section key={column.kind}><h2>{title}</h2>{body}</section>;
  }).filter(Boolean);

  const credit = options.showFooterCredit !== false && footerCredit(options, site.name);
  const bottomLinks = !columns.some((column) => column.kind === "links") && links;
  const bottomLogo = (reference || !columns.some((column) => column.kind === "about")) && logo;
  const showBar = credit || bottomLinks || bottomLogo;
  if (!sections.length && !showBar && !options.ads.footer.desktop && !options.ads.footer.mobile) return null;
  return (
    <footer className={reference ? "ap-footer ap-feed-footer" : "ap-footer"}>
      <AdBanner site={site} placement="footer" />
      {sections.length > 0 && (
        <div className="ap-footer-inner" data-columns={Math.min(sections.length, 4)}
          style={{ "--ap-footer-columns": Math.min(sections.length, 4) } as CSSProperties}>
          {sections}
        </div>
      )}
      {showBar && (
        <div className={reference ? "ap-credit" : "ap-footnote"}>
          {(credit || bottomLinks) && (
            <div>
              {credit && <FooterCredit {...credit} />}
              {bottomLinks && <nav className="ap-footer-bottom-links" aria-label="Footer navigation">{bottomLinks}</nav>}
            </div>
          )}
          {bottomLogo && (
            <ContentLink site={site} navigate={navigate}
              className={options.footerLogo || options.showFooterLogo === true || (!credit && !bottomLinks) ? "ap-foot-logo" : "ap-foot-logo ap-legacy-foot-logo"}>
              <img src={bottomLogo} alt={site.name} />
            </ContentLink>
          )}
          {!reference && (
            <a className="ap-back-top-link" href="#ap-page-top" aria-label="Back to top"><ChevronUp size={18} /></a>
          )}
        </div>
      )}
    </footer>
  );
}
