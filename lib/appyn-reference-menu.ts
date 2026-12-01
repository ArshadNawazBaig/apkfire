import type { MenuItem } from "./types";
export function referenceMenu(location: "header" | "mobile"): MenuItem[] {
  const category = (label: string) => "?category=" + encodeURIComponent(label);
  const home = { id: "home", label: "Home", url: "/" },
    games = { id: "games", label: "Games", url: category("Games") },
    blog = { id: "blog", label: "Blog", url: "?section=blog" };
  const rtl = { id: "rtl", label: "RTL", url: "?reader=toggle" };
  const buy = {
    id: "buy",
    label: "Buy",
    url: "https://themespixel.net/en/theme/appyn/",
    icon: "shopping-cart",
  };
  if (location === "mobile")
    return [
      { ...home, icon: "house" },
      { ...games, icon: "gamepad" },
      { ...blog, icon: "blog" },
      { ...rtl, icon: "exchange-alt" },
      buy,
    ];
  return [
    home,
    games,
    { id: "social", label: "Social", url: category("Social") },
    { id: "categories", label: "More categories", url: "#" },
    {
      id: "photo",
      label: "Fotografía",
      url: category("Fotografía"),
      parentId: "categories",
    },
    {
      id: "comms",
      label: "Comunicación",
      url: category("Comunicación"),
      parentId: "categories",
    },
    {
      id: "maps-child",
      label: "Mapas y navegación",
      url: category("Mapas y navegación"),
      parentId: "comms",
    },
    {
      id: "video",
      label: "Video",
      url: category("Video"),
      parentId: "comms",
    },
    {
      id: "entertain",
      label: "Entretenimiento",
      url: category("Entretenimiento"),
      parentId: "comms",
    },
    {
      id: "music",
      label: "Música y audio",
      url: category("Música y audio"),
      parentId: "categories",
    },
    {
      id: "maps",
      label: "Mapas y navegación",
      url: category("Mapas y navegación"),
      parentId: "categories",
    },
    {
      id: "tools",
      label: "Herramientas",
      url: category("Herramientas"),
      parentId: "categories",
    },
    blog,
    rtl,
    buy,
  ];
}
