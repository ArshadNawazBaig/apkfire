import { safeLink } from "@/lib/inline-format";

const inline = new Set(["STRONG", "B", "I", "EM", "CODE", "A", "BR"]);
const blocks = new Set([
  "P",
  "H1",
  "H2",
  "H3",
  "H4",
  "H5",
  "H6",
  "BLOCKQUOTE",
  "OL",
  "UL",
  "LI",
  "DIV",
]);
const omitted =
  "script,style,noscript,template,iframe,object,embed,link,meta,svg,math,form,input,textarea,button";

export function cleanClipboardHtml(html: string) {
  const source = document.createElement("template");
  source.innerHTML = html;
  source.content.querySelectorAll(omitted).forEach((el) => el.remove());
  const output = document.createElement("div");

  function plain(node: Node): string {
    if (node.nodeType === Node.TEXT_NODE) return node.textContent || "";
    if (!(node instanceof Element)) return "";
    const body = Array.from(node.childNodes, plain).join("");
    if (node.tagName === "IMG") return node.getAttribute("alt") || "";
    if (node.tagName === "BR") return "\n";
    if (["TD", "TH"].includes(node.tagName)) return body + "\t";
    return blocks.has(node.tagName) ||
      ["TR", "FIGURE", "PRE", "SECTION"].includes(node.tagName)
      ? body + "\n"
      : body;
  }

  // Tables, nested lists and unrecognized embeds cannot round-trip in the block
  // model. Keep their text and line breaks, without accepting private atom data.
  if (
    source.content.querySelector(
      "table,pre,figure,video,audio,ul ul,ul ol,ol ul,ol ol,[data-pm-slice] [data-block-id]"
    )
  ) {
    const text = Array.from(source.content.childNodes, plain)
      .join("")
      .trimEnd();
    for (const line of text.split(/\r?\n/)) {
      const p = document.createElement("p");
      p.textContent = line;
      output.append(p);
    }
    return output.innerHTML;
  }
  function copy(node: Node, parent: HTMLElement) {
    if (node.nodeType === Node.TEXT_NODE) {
      parent.append(document.createTextNode(node.textContent || ""));
      return;
    }
    if (!(node instanceof Element)) return;
    const tag = node.tagName;
    if (tag === "IMG") {
      const alt = node.getAttribute("alt");
      if (alt) parent.append(document.createTextNode(alt));
      return;
    }
    let target = parent;
    if (inline.has(tag) || blocks.has(tag)) {
      const href =
        tag === "A" ? safeLink(node.getAttribute("href") || "") : null;
      if (tag !== "A" || href) {
        const normalized =
          tag === "H1" ? "h2" : /^H[456]$/.test(tag) ? "h3" : tag.toLowerCase();
        target = document.createElement(normalized);
        if (href) target.setAttribute("href", href);
        parent.append(target);
      }
    }
    for (const child of node.childNodes) copy(child, target);
  }
  for (const child of source.content.childNodes) copy(child, output);
  return output.innerHTML;
}
