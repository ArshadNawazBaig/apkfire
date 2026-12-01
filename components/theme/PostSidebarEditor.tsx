"use client";

import { getPostSidebarWidgets, postWidgetKinds, postWidgetTitle } from "@/lib/post-sidebar";
import type { AppfireOptions, Entry, PostSidebarKind, PostSidebarWidget, Site } from "@/lib/types";
import { Setting } from "./PanelFields";
import { ThemeWidgetLayout } from "./ThemeWidgetLayout";

interface LayoutProps {
  options: AppfireOptions;
  site: Site;
  apps: Entry[];
  kind: PostSidebarKind;
  onChange: (widgets: PostSidebarWidget[]) => void;
}

export function PostSidebarEditor({
  onKindChange,
  ...props
}: LayoutProps & {
  onKindChange: (kind: PostSidebarKind) => void;
}) {
  return (
    <Setting
      label="Post sidebar widgets"
      help="Choose which widgets appear on app posts and blog posts, and arrange their order."
    >
      <div className="wp-sidebar-kinds" role="group" aria-label="Post type">
        {(["app", "blog"] as const).map((kind) => (
          <button
            type="button"
            key={kind}
            aria-pressed={props.kind === kind}
            onClick={() => onKindChange(kind)}
          >
            {kind === "app" ? "App posts" : "Blog posts"}
          </button>
        ))}
      </div>
      <ThemeWidgetLayout
        key={props.site.id + "/" + props.kind}
        location="sidebar"
        widgets={getPostSidebarWidgets(props.options, props.kind)}
        kinds={postWidgetKinds.filter((kind) => kind !== "mostViewed" || props.options.referenceCatalog)}
        heading={(widget) => postWidgetTitle(widget, props.options)}
        {...props}
      />
    </Setting>
  );
}
