import {
  FileText,
  Files,
  Globe2,
  Image as ImageIcon,
  LayoutDashboard,
  Palette,
  ScanSearch,
  Settings2,
  Users,
} from "lucide-react";

export const navGroups = [
  {
    label: "Workspace",
    links: [
      { key: "overview", label: "Overview", Icon: LayoutDashboard },
      { key: "sites", label: "Websites", Icon: Globe2 },
      { key: "users", label: "User access", Icon: Users },
    ],
  },
  {
    label: "Content",
    links: [
      { key: "posts", label: "Posts", Icon: FileText },
      { key: "pages", label: "Pages", Icon: Files },
      { key: "media", label: "Media library", Icon: ImageIcon },
    ],
  },
  {
    label: "Site tools",
    links: [
      { key: "theme", label: "Theme studio", Icon: Palette },
      { key: "seo", label: "SEO center", Icon: ScanSearch },
      { key: "settings", label: "Settings", Icon: Settings2 },
    ],
  },
] as const;
export type View =
  | (typeof navGroups)[number]["links"][number]["key"]
  | "post-editor"
  | "page-editor";
export type Route = {
  view: View;
  site?: string;
  entry?: string;
  filter?: string;
};
export const viewLabel = (view: View) =>
  view === "post-editor"
    ? "Post editor"
    : view === "page-editor"
      ? "Page editor"
      : navGroups
          .flatMap((group) => [...group.links])
          .find((link) => link.key === view)?.label || "Overview";
export function readRoute(): Route {
  const params = new URLSearchParams(window.location.hash.slice(1));
  const value = params.get("view") || "overview";
  const view = [
    "post-editor",
    "page-editor",
    ...navGroups.flatMap((group) => group.links.map((link) => link.key)),
  ].includes(value)
    ? (value as View)
    : "overview";
  return {
    view,
    site: params.get("site") || undefined,
    entry: params.get("entry") || undefined,
    filter: params.get("filter") || undefined,
  };
}
export type Go = (
  view: View,
  options?: { entry?: string; site?: string; filter?: string },
) => void;
