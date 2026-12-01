const fonts: Record<string, string> = {
  "Open Sans": "'Open Sans Variable', Arial, sans-serif",
  Rubik: "'Rubik Variable', Arial, sans-serif",
  "DM Sans": "'DM Sans Variable', Arial, sans-serif",
  System: "system-ui, sans-serif",
  Inter: "Inter, Arial, sans-serif",
  "Space Grotesk": "Arial, sans-serif",
  "Space Mono": "ui-monospace, monospace",
  Georgia: "Georgia, serif",
};

export function themeFontFamily(name: string) {
  const safe = /^[A-Za-z][A-Za-z0-9 -]{0,45}$/.test(name) ? name : "Open Sans";
  return Object.hasOwn(fonts, safe)
    ? fonts[safe]
    : `'${safe}', system-ui, sans-serif`;
}
