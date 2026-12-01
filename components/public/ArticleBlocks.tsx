import { Fragment, type ReactNode } from "react";
import type { Block, InlineField } from "@/lib/types";
import { getInlineRuns, safeLink } from "@/lib/inline-format";
import { ChevronDown } from "lucide-react";
import { GameDetails } from "./GameDetails";
import "@/styles/public.css";

function InlineText({
  block,
  field = "text",
}: {
  block: Block;
  field?: InlineField;
}) {
  return getInlineRuns(block, field).map((run, index) => {
    let content: ReactNode = run.text.split(/\r\n|\r|\n/).map((line, i) => (
      <Fragment key={i}>
        {i > 0 && <br />}
        {line}
      </Fragment>
    ));
    if (run.code) content = <code>{content}</code>;
    if (run.italic) content = <em>{content}</em>;
    if (run.bold) content = <strong>{content}</strong>;
    if (run.href) content = <a href={run.href}>{content}</a>;
    return <Fragment key={index}>{content}</Fragment>;
  });
}

export function blockAnchor(id: string) {
  return `block-${id.replace(/[^a-z0-9_-]/gi, "-")}`;
}

function ArticleBlock({ block }: { block: Block }) {
  const content = <InlineText block={block} />;
  switch (block.type) {
    case "game":
      return <GameDetails block={block} />;
    case "heading":
      return block.level === 3 ? (
        <h3 id={blockAnchor(block.id)}>{content}</h3>
      ) : (
        <h2 id={blockAnchor(block.id)}>{content}</h2>
      );
    case "quote":
      return <blockquote>{content}</blockquote>;
    case "list": {
      const List = block.ordered ? "ol" : "ul";
      return (
        <List>
          {(block.items ?? []).map((_, i) => (
            <li key={i}>
              <InlineText block={block} field={i} />
            </li>
          ))}
        </List>
      );
    }
    case "image": {
      const url = block.url && safeLink(block.url);
      return url ? (
        <figure>
          <img src={url} loading="lazy" alt={block.alt ?? ""} />
          {block.text && <figcaption>{content}</figcaption>}
        </figure>
      ) : null;
    }
    case "faq":
      return (
        <details className="arc-faq" open>
          <summary>
            {content}
            <ChevronDown size={16} aria-hidden />
          </summary>
          <p>
            <InlineText block={block} field="answer" />
          </p>
        </details>
      );
    default:
      return <p>{content}</p>;
  }
}

export function ArticleBlocks({ blocks }: { blocks: Block[] }) {
  return (
    <div className="arc-prose">
      {blocks.map((block) => (
        <ArticleBlock key={block.id} block={block} />
      ))}
    </div>
  );
}
