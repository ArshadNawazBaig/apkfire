import glyphs from "./menu-icons.json";

const icons: Record<string, string> = glyphs;

/** Accept a Font Awesome name, its class list, or a pasted icon tag as plain text. */
export function menuIconName(value: string) {
  if (Object.hasOwn(icons, value)) return value;
  const classes = value.match(/class=["']([^"']+)["']/i)?.[1] || value;
  const words = classes.trim().split(/\s+/);
  const brand = words.includes("fa-brands") || words.includes("fab");
  const glyph = words.find(
    (word) =>
      /^fa-/.test(word) &&
      !["fa-solid", "fa-regular", "fa-brands"].includes(word),
  );
  return glyph ? (brand ? "brand:" : "") + glyph.slice(3) : value.trim();
}

export function ThemeIcon({
  name,
  className = "",
}: {
  name: string;
  className?: string;
}) {
  const key = menuIconName(name),
    glyph = icons[key];
  if (typeof glyph !== "string") return null;
  return (
    <span
      className={`ap-fa ${key.startsWith("brand:") ? "ap-fa-brand" : ""} ${className}`}
      aria-hidden
    >
      {glyph}
    </span>
  );
}
