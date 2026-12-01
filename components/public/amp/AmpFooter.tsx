/** @jsxImportSource preact */
import { h } from "preact";
import type { AppfireOptions, Site } from "@/lib/types";
import { footerColumnTitle, footerCredit } from "@/lib/footer";
import { categoryMenuItems } from "../category-menu";
import { footerApps, footerCategories } from "../footer-data";
import { footerMenuItems } from "../footer-menu";
import { appTitle, directoryPath, entryPath, resolveMenuLink, sitePath, type EntrySummary } from "../paths";

export function AmpFooter({ site, options, entries }: { site: Site; options: AppfireOptions; entries: EntrySummary[] }) {
  const columns = options.footerColumns ?? [];
  const published = entries.filter((entry) => entry.siteId === site.id && entry.status === "published");
  const apps = published.filter((entry) => entry.type === "post" && entry.postKind === "app");
  const pages = published.filter((entry) => entry.type === "page");
  const menu = options.showFooterLinks !== false &&
    (options.menus.footer.length || options.showFooterLinks || options.footerColumns !== undefined)
    ? categoryMenuItems(site, published, footerMenuItems(options, pages))
    : [];
  const links = menu.filter((item) => item.url !== "?reader=toggle").map((item) => {
    const link = resolveMenuLink(site, item, published);
    const href = link.entry ? entryPath(site, link.entry) : link.href ?? directoryPath(site, link.target);
    return <a key={item.id} href={href}>{item.label}</a>;
  });
  const nav = links.length > 0 && <nav aria-label="Footer navigation">{links}</nav>;
  const widgets = columns.map((column) => {
    const title = footerColumnTitle(column, options, site.name);
    let content;
    if (column.kind === "links") content = nav;
    else if (column.kind === "about" || column.kind === "text") {
      const copy = column.text ?? (column.kind === "about" ? site.description : "");
      if (copy) content = <p>{copy}</p>;
    } else if (column.kind === "categories") {
      const categories = footerCategories(site, apps, column);
      if (categories.length) content = <ul>{categories.map((category) =>
        <li key={category}><a href={directoryPath(site, { category })}>{category}</a></li>
      )}</ul>;
    } else {
      const selected = footerApps(apps, column, options);
      if (selected.length) content = <ul>{selected.map((app) =>
        <li key={app.id}><a href={entryPath(site, app)}>{appTitle(app)}</a></li>
      )}</ul>;
    }
    return content ? <section key={column.kind}><h2>{title}</h2>{content}</section> : null;
  }).filter(Boolean);
  const logo = options.showFooterLogo !== false &&
    (options.footerLogo || ((options.footerColumns !== undefined || options.showFooterLogo) && options.logo));
  const credit = options.showFooterCredit !== false && footerCredit(options, site.name);
  const bottomNav = !columns.some((column) => column.kind === "links") && nav;
  if (!widgets.length && !logo && !credit && !bottomNav) return null;
  return (
    <footer className="reader-footer">
      {widgets.length > 0 && <div className="footer-widgets">{widgets}</div>}
      {credit && <p>{credit.prefix}{credit.url ? <a href={credit.url}>{credit.label}</a> : credit.label}</p>}
      {bottomNav}
      {logo && <a href={sitePath(site)}>{h("amp-img", { src: logo, width: 120, height: 40, layout: "fixed", alt: site.name })}</a>}
    </footer>
  );
}
