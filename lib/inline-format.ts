import type { Block, InlineField, InlineMarks } from "./types";

type InlineBlock = Pick<Block, "text" | "items" | "answer" | "formatting">;
export interface InlineRun extends InlineMarks {
  text: string;
}

export function safeLink(raw: string): string | null {
  if (!raw || raw !== raw.trim() || /[\u0000-\u001f\u007f\\]/.test(raw))
    return null;
  if (/^\/(?![/\\])/.test(raw) || /^#[\w-]+$/.test(raw)) return raw;
  if (!/^https?:\/\/[^/]/i.test(raw)) return null;
  try {
    const url = new URL(raw);
    if (
      ["https:", "http:"].includes(url.protocol) &&
      !url.username &&
      !url.password
    )
      return url.href;
  } catch {
    /* Invalid destinations remain readable as plain text. */
  }
  return null;
}

export function inlineFieldText(
  block: InlineBlock,
  field: InlineField,
): string {
  if (typeof field === "number") return block.items?.[field] ?? "";
  return block[field] ?? "";
}

function splitsSurrogatePair(text: string, offset: number) {
  const before = text.charCodeAt(offset - 1);
  const after = text.charCodeAt(offset);
  return (
    before >= 0xd800 && before <= 0xdbff && after >= 0xdc00 && after <= 0xdfff
  );
}

export function validInlineRange(
  text: string,
  from: number,
  to: number,
): boolean {
  return (
    Number.isSafeInteger(from) &&
    Number.isSafeInteger(to) &&
    from >= 0 &&
    from < to &&
    to <= text.length &&
    !splitsSurrogatePair(text, from) &&
    !splitsSurrogatePair(text, to)
  );
}

export type InlineToken =
  | { kind: "text" | "bold" | "italic" | "code"; value: string }
  | { kind: "link"; value: string; url: string };
export function inlineTokens(text: string): InlineToken[] {
  return text
    .split(
      /(\*\*[^*\n]+\*\*|\*[^*\n]+\*|\x60[^\x60\n]+\x60|\[[^\]\n]+\]\([^\s()]+\))/g,
    )
    .map((piece) => {
      if (piece.startsWith("**") && piece.endsWith("**") && piece.length > 4)
        return { kind: "bold", value: piece.slice(2, -2) };
      if (piece.startsWith("*") && piece.endsWith("*") && piece.length > 2)
        return { kind: "italic", value: piece.slice(1, -1) };
      if (
        piece.startsWith("\x60") &&
        piece.endsWith("\x60") &&
        piece.length > 2
      )
        return { kind: "code", value: piece.slice(1, -1) };
      const link = /^\[([^\]]+)\]\(([^\s()]+)\)$/.exec(piece);
      if (link) {
        const url = safeLink(link[2]);
        return url
          ? { kind: "link", value: link[1], url }
          : { kind: "text", value: link[1] };
      }
      return { kind: "text", value: piece };
    });
}

export function getInlineRuns(
  block: InlineBlock,
  field: InlineField = "text",
): InlineRun[] {
  const source = inlineFieldText(block, field);
  if (!source) return [];
  if (block.formatting === undefined) {
    return inlineTokens(source)
      .filter((token) => token.value)
      .map((token) => {
        if (token.kind === "link")
          return { text: token.value, href: token.url };
        if (token.kind === "text") return { text: token.value };
        return { text: token.value, [token.kind]: true };
      });
  }
  const ranges = block.formatting
    .filter((range) => range.field === field)
    .sort((a, b) => a.from - b.from);
  const runs: InlineRun[] = [];
  let offset = 0;
  for (const range of ranges) {
    if (range.from < offset || !validInlineRange(source, range.from, range.to))
      continue;
    if (range.from > offset)
      runs.push({ text: source.slice(offset, range.from) });
    const run: InlineRun = { text: source.slice(range.from, range.to) };
    if (range.bold) run.bold = true;
    if (range.italic) run.italic = true;
    if (range.code) run.code = true;
    if (range.href) {
      const href = safeLink(range.href);
      if (href) run.href = href;
    }
    runs.push(run);
    offset = range.to;
  }
  if (offset < source.length) runs.push({ text: source.slice(offset) });
  return runs;
}

export function plainInlineText(
  block: InlineBlock,
  field: InlineField = "text",
): string {
  if (block.formatting !== undefined) return inlineFieldText(block, field);
  return getInlineRuns(block, field)
    .map((run) => run.text)
    .join("");
}
