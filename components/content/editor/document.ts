import {
  Schema,
  type Mark,
  type Node as PMNode,
  type NodeSpec,
} from "prosemirror-model";
import { Plugin } from "prosemirror-state";
import { getInlineRuns, safeLink } from "@/lib/inline-format";
import type {
  Block,
  InlineField,
  InlineFormat,
  InlineMarks,
} from "@/lib/types";

const attributes = { id: { default: null }, block: { default: null } };
const textBlock: NodeSpec = {
  group: "block",
  content: "inline*",
  attrs: attributes,
};
const list: NodeSpec = {
  group: "block",
  content: "list_item+",
  attrs: attributes,
};
const atom: NodeSpec = {
  group: "block",
  atom: true,
  attrs: attributes,
  selectable: true,
};

export const editorSchema = new Schema({
  nodes: {
    doc: { content: "block+" },
    paragraph: {
      ...textBlock,
      attrs: { ...attributes, placeholder: { default: false } },
      parseDOM: [{ tag: "p" }],
      toDOM: () => ["p", 0],
    },
    heading: {
      ...textBlock,
      defining: true,
      attrs: { ...attributes, level: { default: 2 } },
      parseDOM: [1, 2, 3, 4, 5, 6].map((level) => ({
        tag: "h" + level,
        attrs: { level: level < 3 ? 2 : 3 },
      })),
      toDOM: (node) => [node.attrs.level === 3 ? "h3" : "h2", 0],
    },
    blockquote: {
      ...textBlock,
      defining: true,
      parseDOM: [{ tag: "blockquote" }],
      toDOM: () => ["blockquote", 0],
    },
    bullet_list: { ...list, parseDOM: [{ tag: "ul" }], toDOM: () => ["ul", 0] },
    ordered_list: {
      ...list,
      parseDOM: [{ tag: "ol" }],
      toDOM: () => ["ol", 0],
    },
    list_item: {
      content: "paragraph",
      defining: true,
      parseDOM: [{ tag: "li" }],
      toDOM: () => ["li", 0],
    },
    faq: {
      group: "block",
      content: "question answer",
      defining: true,
      isolating: true,
      attrs: attributes,
      parseDOM: [{ tag: "section.cms-rich-faq" }],
      toDOM: () => ["section", { class: "cms-rich-faq" }, 0],
    },
    question: {
      content: "inline*",
      parseDOM: [{ tag: ".cms-rich-question" }],
      toDOM: () => ["div", { class: "cms-rich-question" }, 0],
    },
    answer: {
      content: "inline*",
      parseDOM: [{ tag: ".cms-rich-answer" }],
      toDOM: () => ["div", { class: "cms-rich-answer" }, 0],
    },
    image: {
      ...atom,
      toDOM(node) {
        const source = node.attrs.block as Block | null;
        const url = source?.url && safeLink(source.url);
        return url
          ? ["figure", ["img", { src: url, alt: source?.alt ?? "" }]]
          : ["figure", "Image"];
      },
    },
    game: {
      ...atom,
      toDOM: (node) => [
        "aside",
        { class: "cms-rich-game" },
        String(node.attrs.block?.text || "Game details"),
      ],
    },
    text: { group: "inline" },
    hard_break: {
      group: "inline",
      inline: true,
      selectable: false,
      parseDOM: [{ tag: "br" }],
      toDOM: () => ["br"],
      leafText: () => "\n",
    },
  },
  marks: {
    strong: {
      parseDOM: [
        { tag: "strong" },
        {
          tag: "b",
          getAttrs: (node) => node.style.fontWeight !== "normal" && null,
        },
        {
          style: "font-weight",
          getAttrs: (value) => /^(bold(er)?|[6-9]00)$/.test(value) && null,
        },
      ],
      toDOM: () => ["strong", 0],
    },
    em: {
      parseDOM: [{ tag: "em" }, { tag: "i" }, { style: "font-style=italic" }],
      toDOM: () => ["em", 0],
    },
    code: { code: true, parseDOM: [{ tag: "code" }], toDOM: () => ["code", 0] },
    link: {
      attrs: { href: {} },
      inclusive: false,
      parseDOM: [
        {
          tag: "a[href]",
          getAttrs: (node) => {
            const href = safeLink(node.getAttribute("href") ?? "");
            return href ? { href } : false;
          },
        },
      ],
      toDOM: (mark) => [
        "a",
        {
          href:
            typeof mark.attrs.href === "string"
              ? safeLink(mark.attrs.href)
              : undefined,
        },
        0,
      ],
    },
  },
});

const { nodes, marks } = editorSchema;

function inlineNodes(source: Block, field: InlineField): PMNode[] {
  const content: PMNode[] = [];
  let endedWithCR = false;
  for (const run of getInlineRuns(source, field)) {
    const applied: Mark[] = [];
    if (run.bold) applied.push(marks.strong.create());
    if (run.italic) applied.push(marks.em.create());
    if (run.code) applied.push(marks.code.create());
    const href = run.href && safeLink(run.href);
    if (href) applied.push(marks.link.create({ href }));
    const value =
      endedWithCR && run.text.startsWith("\n") ? run.text.slice(1) : run.text;
    endedWithCR = run.text.endsWith("\r");
    value.split(/\r\n?|\n/).forEach((text, index) => {
      if (index) content.push(nodes.hard_break.create(null, null, applied));
      if (text) content.push(editorSchema.text(text, applied));
    });
  }
  return content;
}

const originalNodes = new WeakMap<Block, PMNode>();

function blockToNode(block: Block): PMNode {
  const cached = originalNodes.get(block);
  if (cached) return cached;
  const attrs = { block, id: block.id };
  let node: PMNode;
  switch (block.type) {
    case "image":
    case "game":
      node = nodes[block.type].create(attrs);
      break;
    case "faq":
      node = nodes.faq.create(attrs, [
        nodes.question.create(null, inlineNodes(block, "text")),
        nodes.answer.create(null, inlineNodes(block, "answer")),
      ]);
      break;
    case "list": {
      const fields = block.items?.length ? block.items : [""];
      const items = fields.map((_, index) =>
        nodes.list_item.create(
          null,
          nodes.paragraph.create(null, inlineNodes(block, index)),
        ),
      );
      node = (block.ordered ? nodes.ordered_list : nodes.bullet_list).create(
        attrs,
        items,
      );
      break;
    }
    case "heading":
      node = nodes.heading.create(
        { ...attrs, level: block.level ?? 2 },
        inlineNodes(block, "text"),
      );
      break;
    default:
      node = (
        block.type === "quote" ? nodes.blockquote : nodes.paragraph
      ).create(attrs, inlineNodes(block, "text"));
  }
  originalNodes.set(block, node);
  return node;
}

export function blocksToDoc(blocks: readonly Block[]): PMNode {
  if (!blocks.length)
    return nodes.doc.create(
      null,
      nodes.paragraph.create({ id: crypto.randomUUID(), placeholder: true }),
    );
  const taken = new Set<string>();
  const contents = blocks.map((block) => {
    const node = blockToNode(block);
    const id =
      isId(block.id) && !taken.has(block.id) ? block.id : freshId(node, taken);
    taken.add(id);
    return id === block.id
      ? node
      : node.type.create({ ...node.attrs, id }, node.content);
  });
  return nodes.doc.create(null, contents);
}

function readMarks(node: PMNode): InlineMarks {
  const style: InlineMarks = {};
  for (const mark of node.marks) {
    if (mark.type === marks.strong) style.bold = true;
    if (mark.type === marks.em) style.italic = true;
    if (mark.type === marks.code) style.code = true;
    if (mark.type === marks.link && typeof mark.attrs.href === "string") {
      const href = safeLink(mark.attrs.href);
      if (href) style.href = href;
    }
  }
  return style;
}

function fieldText(
  node: PMNode,
  field: InlineField,
  formatting: InlineFormat[],
): string {
  let value = "";
  const firstRange = formatting.length;
  node.forEach((child) => {
    const text = child.isText
      ? child.text!
      : child.type === nodes.hard_break
        ? "\n"
        : "";
    const from = value.length;
    value += text;
    const style = readMarks(child);
    if (!text || !Object.keys(style).length) return;
    const previous = formatting.at(-1);
    if (
      previous?.field === field &&
      previous.to === from &&
      previous.bold === style.bold &&
      previous.italic === style.italic &&
      previous.code === style.code &&
      previous.href === style.href
    ) {
      previous.to = value.length;
    } else {
      formatting.push({ field, from, to: value.length, ...style });
    }
  });
  // Programmatic selections can land between the two UTF-16 units of an
  // emoji. Keep its visible glyph in one run, with the earlier mark winning.
  let end = 0;
  let write = firstRange;
  for (let index = firstRange; index < formatting.length; index++) {
    const range = formatting[index];
    if ((value.codePointAt(range.from - 1) ?? 0) > 0xffff) range.from--;
    if ((value.codePointAt(range.to - 1) ?? 0) > 0xffff) range.to++;
    range.from = Math.max(end, range.from);
    if (range.from < range.to) {
      formatting[write++] = range;
      end = range.to;
    }
  }
  formatting.length = write;
  return value;
}

function nodeToBlock(node: PMNode, id: string): Block {
  const original = node.attrs.block as Block | null;
  if (original) {
    const before = blockToNode(original);
    if (
      node.type === before.type &&
      node.content.eq(before.content) &&
      node.attrs.level === before.attrs.level
    ) {
      return original.id === id ? original : { ...original, id };
    }
  }
  const base: Block = original
    ? { ...original, id }
    : { id, type: "paragraph", text: "" };
  const formatting: InlineFormat[] = [];
  const list =
    node.type === nodes.bullet_list || node.type === nodes.ordered_list;
  if (!list) delete base.ordered;
  if (node.type === nodes.game || node.type === nodes.image)
    return { ...base, type: node.type.name as "game" | "image" };
  if (node.type === nodes.faq) {
    return {
      ...base,
      type: "faq",
      text: fieldText(node.child(0), "text", formatting),
      answer: fieldText(node.child(1), "answer", formatting),
      formatting,
    };
  }
  if (list) {
    const items: string[] = [];
    // Preserve an optional list introduction and its formatting even though
    // the editing surface only displays individual list items.
    const text =
      original?.type === "list" && original.text
        ? fieldText(
            nodes.paragraph.create(null, inlineNodes(original, "text")),
            "text",
            formatting,
          )
        : "";
    node.forEach((item, _, index) =>
      items.push(fieldText(item.child(0), index, formatting)),
    );
    return {
      ...base,
      type: "list",
      text,
      items,
      ordered: node.type === nodes.ordered_list,
      formatting,
    };
  }
  const text = fieldText(node, "text", formatting);
  if (node.type === nodes.heading)
    return {
      ...base,
      type: "heading",
      level: node.attrs.level === 3 ? 3 : 2,
      text,
      formatting,
    };
  return {
    ...base,
    type: node.type === nodes.blockquote ? "quote" : "paragraph",
    text,
    formatting,
  };
}

const generatedIds = new WeakMap<PMNode, string>();
const serializedBlocks = new WeakMap<PMNode, Block>();
const isId = (value: unknown): value is string =>
  typeof value === "string" && /^[a-zA-Z0-9_-]{1,100}$/.test(value);

function freshId(node: PMNode, taken: Set<string>): string {
  let value = generatedIds.get(node);
  if (!value || taken.has(value)) {
    do {
      value = crypto.randomUUID();
    } while (taken.has(value));
    generatedIds.set(node, value);
  }
  return value;
}

export function docToBlocks(doc: PMNode): Block[] {
  if (
    doc.childCount === 1 &&
    doc.firstChild?.attrs.placeholder &&
    !doc.firstChild.content.size
  )
    return [];
  const result: Block[] = [];
  const taken = new Set<string>();
  doc.forEach((node) => {
    const id =
      isId(node.attrs.id) && !taken.has(node.attrs.id)
        ? node.attrs.id
        : freshId(node, taken);
    taken.add(id);
    const cached = serializedBlocks.get(node);
    const block = cached?.id === id ? cached : nodeToBlock(node, id);
    serializedBlocks.set(node, block);
    result.push(block);
  });
  return result;
}

// Splitting and pasting can copy node attributes. Keep the old ID on the
// mapped original, including when an identical copy was inserted before it.
export function stableBlockIds(): Plugin {
  return new Plugin({
    appendTransaction(transactions, oldState, state) {
      if (!transactions.some((tr) => tr.docChanged)) return null;
      const reserved = new Set<string>();
      const idAtPosition = new Map<number, string>();
      state.doc.forEach((node, pos) => {
        if (isId(node.attrs.id)) {
          reserved.add(node.attrs.id);
          idAtPosition.set(pos, node.attrs.id);
        }
      });
      if (reserved.size === state.doc.childCount) return null;
      const preferred = new Map<string, number>();
      oldState.doc.forEach((node, oldPos) => {
        if (!isId(node.attrs.id)) return;
        const pos = transactions.reduce(
          (p, tr) => tr.mapping.map(p, 1),
          oldPos,
        );
        if (idAtPosition.get(pos) === node.attrs.id)
          preferred.set(node.attrs.id, pos);
      });
      const seen = new Set<string>();
      const tr = state.tr;
      state.doc.forEach((node, pos) => {
        const id = node.attrs.id;
        if (isId(id) && !seen.has(id) && (preferred.get(id) ?? pos) === pos) {
          seen.add(id);
          return;
        }
        const assigned = freshId(node, reserved);
        reserved.add(assigned);
        tr.setNodeMarkup(pos, undefined, { ...node.attrs, id: assigned });
      });
      return tr.docChanged ? tr.setMeta("addToHistory", false) : null;
    },
  });
}
