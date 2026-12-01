import type { ReactNode } from "react";
import { categoryKey, resolvedCategoryNames } from "@/lib/categories";
import { getPostSidebarWidgets, postWidgetTitle } from "@/lib/post-sidebar";
import { getAppfireOptions } from "@/lib/theme-defaults";
import type {
  PostSidebarKind,
  Site,
} from "@/lib/types";
import { DirectoryLink, type LocalNavigation } from "./DirectoryLinks";
import {
  AdBanner,
  AppCard,
  CategoryIcon,
  categoryNames,
} from "./DirectoryWidgets";
import type { EntrySummary } from "./paths";
import {
  referenceOrder,
} from "./reference-directory";

import { sidebarApps, sidebarTags } from "./sidebar-data";

type Props = {
  tagsOverride?: string[];
  site: Site;
  entries: EntrySummary[];
  navigate?: LocalNavigation;
  blog?: boolean;
  postKind?: PostSidebarKind;
};

function WidgetSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section>
      {title && <h2>{title}</h2>}
      {children}
    </section>
  );
}

// Resolving the content here lets the post use the entire row when its sidebar is empty.
export function sidebarContent({
  site,
  entries,
  navigate,
  postKind,
  blog = false,
  tagsOverride,
}: Props) {
  const options = getAppfireOptions(site.theme);
  const isBlog = postKind ? postKind === "blog" : blog;
  // Directory and standalone-page sidebars retain their original presets.
  const widgets = getPostSidebarWidgets(
    postKind ? options : { ...options, postSidebars: undefined },
    isBlog ? "blog" : "app",
  );
  const published = entries.filter(
    (e) => e.siteId === site.id && e.status === "published",
  );
  const apps = published.filter(
    (e) => e.type === "post" && e.postKind === "app",
  );
  const sections = widgets.map((widget) => {
    const { kind, limit } = widget;
    const title = postWidgetTitle(widget, options);
    switch (kind) {
      case "ad": {
        const ad = options.ads.sidebar;
        if (!ad.desktop && !ad.mobile) return null;
        const banner = <AdBanner key={kind} site={site} placement="sidebar" />;
        return widget.title?.trim() ? (
          <WidgetSection key={kind} title={title}>
            {banner}
          </WidgetSection>
        ) : (
          banner
        );
      }
      case "text":
        return widget.text?.trim() ? (
          <WidgetSection key={kind} title={title}>
            <p className="ap-widget-text">{widget.text}</p>
          </WidgetSection>
        ) : null;
      case "categories": {
        const available = categoryNames(site, apps);
        const allowed = new Set(available.map(categoryKey));
        const defaults = options.referenceCatalog
          ? [...referenceOrder.sidebarCategories, ...options.catalogCategories]
          : available;
        const categories = resolvedCategoryNames(
          options,
          widget.categories ?? defaults,
        )
          .filter(
            (name) =>
              widget.categories === undefined || allowed.has(categoryKey(name)),
          )
          .slice(0, limit);
        return categories.length ? (
          <WidgetSection key={kind} title={title}>
            <nav className="ap-widget-cats" aria-label="App categories">
              {categories.map((category) => (
                <DirectoryLink
                  key={category}
                  site={site}
                  navigate={navigate}
                  target={{ category }}
                >
                  <CategoryIcon site={site} category={category} />
                  {category}
                </DirectoryLink>
              ))}
            </nav>
          </WidgetSection>
        ) : null;
      }
      case "tags": {
        const tags = tagsOverride ?? sidebarTags(options, published, apps, Boolean(postKind));
        return tags.length ? (
          <WidgetSection key={kind} title={title}>
            <nav className="ap-tag-links" aria-label="Browse tags">
              {tags.slice(0, limit).map((tag) => (
                <DirectoryLink
                  key={tag}
                  site={site}
                  navigate={navigate}
                  target={{ tag }}
                >
                  {tag}
                </DirectoryLink>
              ))}
            </nav>
          </WidgetSection>
        ) : null;
      }
      default: {
        const list = sidebarApps(apps, widget, options, Boolean(postKind));
        if (!list.length && (postKind || !options.referenceCatalog))
          return null;
        return (
          <WidgetSection key={kind} title={title}>
            {list.map((entry) => (
              <AppCard
                key={entry.id}
                site={site}
                entry={entry}
                navigate={navigate}
                variant="widget"
              />
            ))}
          </WidgetSection>
        );
      }
    }
  });
  if (postKind && !sections.some(Boolean)) return null;
  return (
    <aside
      className={`ap-sidebar${options.referenceCatalog ? " ap-feed-sidebar" : ""}${options.referenceCatalog && isBlog ? " ap-blog-side" : ""}`}
    >
      {sections}
    </aside>
  );
}

export function DirectorySidebar(props: Props) {
  return sidebarContent(props);
}
