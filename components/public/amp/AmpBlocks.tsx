/** @jsxImportSource preact */
import { Fragment, h, type ComponentChildren } from "preact";
import type { Block, InlineField } from "@/lib/types";
import { getInlineRuns, safeLink } from "@/lib/inline-format";

export function AmpImage({
  src,
  alt,
  square = false,
  media,
}: {
  src: string;
  alt: string;
  square?: boolean;
  media?: string;
}) {
  if (!safeLink(src)) return null;
  return h("amp-img", {
    src,
    alt,
    media,
    width: square ? "108" : "720",
    height: square ? "108" : "405",
    layout: square ? "fixed" : "responsive",
  });
}
function AmpInline({
  block,
  field = "text",
}: {
  block: Block;
  field?: InlineField;
}) {
  return (
    <>
      {getInlineRuns(block, field).map((run) => {
        let content: ComponentChildren = run.text
          .split(/\r\n|\r|\n/)
          .map((line, i) => (
            <Fragment>
              {i > 0 && <br />}
              {line}
            </Fragment>
          ));
        if (run.code) content = <code>{content}</code>;
        if (run.italic) content = <em>{content}</em>;
        if (run.bold) content = <strong>{content}</strong>;
        if (run.href) content = <a href={run.href}>{content}</a>;
        return content;
      })}
    </>
  );
}
export function AmpBlocks({ blocks }: { blocks: Block[] }) {
  return (
    <>
      {blocks.map((block) => {
        const text = <AmpInline block={block} />;
        switch (block.type) {
          case "heading":
            return block.level === 3 ? <h3>{text}</h3> : <h2>{text}</h2>;
          case "quote":
            return <blockquote>{text}</blockquote>;
          case "list": {
            const List = block.ordered ? "ol" : "ul";
            return (
              <List>
                {block.items?.map((_, index) => (
                  <li>
                    <AmpInline block={block} field={index} />
                  </li>
                ))}
              </List>
            );
          }
          case "image":
            return block.url ? (
              <figure>
                <AmpImage src={block.url} alt={block.alt ?? ""} />
                {block.text && <figcaption>{text}</figcaption>}
              </figure>
            ) : null;
          case "faq":
            return (
              <section>
                <h3>{text}</h3>
                <p>
                  <AmpInline block={block} field="answer" />
                </p>
              </section>
            );
          case "game":
            return null;
          default:
            return <p>{text}</p>;
        }
      })}
    </>
  );
}
