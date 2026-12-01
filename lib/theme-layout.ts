// Minimum viewport and corresponding maximum container width in Bootstrap 5.
const breakpoints = [
  ["container", 576, 540],
  ["container-md", 768, 720],
  ["container-lg", 992, 960],
  ["container-xl", 1200, 1140],
  ["container-xxl", 1400, 1320],
] as const;

export const pageWidthChoices = ["fixed", "full", ...breakpoints.map(([preset]) => preset)] as const;
export type PageWidth = (typeof pageWidthChoices)[number];

export const themePageGutter = "10px";

export function themeContentWidth(width: PageWidth) {
  return width === "fixed" ? "1100px" : "100%";
}

export function themeContainerCss(width: PageWidth, surface: "reader" | "amp") {
  const start = breakpoints.findIndex(([preset]) => preset === width);
  if (start === -1) return "";
  // The editor renders previews inside its own viewport. AMP is a standalone document.
  const query = surface === "amp" ? "@media" : "@container appfire-reader";
  const selector = surface === "amp" ? ":root" : `.ap-site[data-page-width="${width}"] > *`;
  return breakpoints.slice(start).map(([, minimum, maximum]) =>
    `${query} (min-width:${minimum}px){${selector}{--arc-content-width:${maximum}px}}`
  ).join("");
}
