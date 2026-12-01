import type { AppynOptions } from "./types";

export const themePageGutter = "10px";

export function themeContentWidth(width: AppynOptions["width"]) {
  return width === "fixed" ? "1100px" : "100%";
}
