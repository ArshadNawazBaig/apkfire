import {
  BookOpen,
  ListTree,
  MessagesSquare,
  RefreshCw,
  DownloadCloud,
  Gamepad2,
  Server,
  Link,
  CircleDollarSign,
  File,
  History,
  House,
  Info,
  Zap,
  LayoutPanelTop,
  PanelRight,
  Palette,
  SlidersHorizontal,
} from "lucide-react";
import type { AppInfoField, AppSection, SocialNetwork } from "@/lib/types";

export const panelGroups = [
  {
    label: "Appearance",
    sections: [
      { id: "general", label: "General options", icon: SlidersHorizontal },
      { id: "home", label: "Home", icon: House },
      { id: "single", label: "Single", icon: File },
      { id: "blog", label: "Blog", icon: BookOpen },
      { id: "menus", label: "Menus", icon: ListTree },
      { id: "colors", label: "Colors", icon: Palette },
      { id: "sidebar", label: "Sidebar", icon: PanelRight },
      { id: "footer", label: "Footer", icon: LayoutPanelTop },
    ],
  },
  {
    label: "Publishing",
    sections: [
      { id: "importer", label: "Content importer", icon: DownloadCloud },
      { id: "updates", label: "Apps to update", icon: RefreshCw },
      { id: "mods", label: "MOD apps", icon: Gamepad2 },
      { id: "servers", label: "External servers", icon: Server },
      { id: "shorteners", label: "Shorteners", icon: Link },
      { id: "history", label: "Version history", icon: History },
      { id: "ads", label: "Advertisements", icon: CircleDollarSign },
      { id: "amp", label: "AMP", icon: Zap },
    ],
  },
  {
    label: "Management",
    sections: [
      { id: "feedback", label: "Comments and reports", icon: MessagesSquare },
      { id: "info", label: "Info", icon: Info },
    ],
  },
] as const;
type PanelItem = (typeof panelGroups)[number]["sections"][number];
export type PanelSection = PanelItem["id"];
export const panelSections = panelGroups.flatMap<PanelItem>((group) => group.sections);
export const boxes: Record<AppSection, string> = {
  description: "Description",
  news: "What's new",
  screenshots: "Screenshots",
  video: "Video",
  downloads: "Download links",
  versions: "Version history",
  related: "Related apps",
};
export const fields: Record<AppInfoField, string> = {
  publisher: "Developer",
  version: "Version",
  android: "Android requirement",
  size: "File size",
  releaseDate: "Release date",
  updatedDate: "Last updated",
  installs: "Installs",
  price: "Price",
};
export const networks: Record<SocialNetwork, string> = {
  facebook: "Facebook",
  x: "Twitter",
  instagram: "Instagram",
  youtube: "YouTube",
  pinterest: "Pinterest",
  telegram: "Telegram",
};
