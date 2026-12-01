import type { ReactNode } from "react";
import { customBoxesAt } from "@/lib/entry-display";
import type { AppSection, ContentBox, Entry, Site } from "@/lib/types";
import { ArticleBlocks } from "../ArticleBlocks";
export function ArticleBox({
  title,
  children,
  id,
}: {
  title: string;
  children: ReactNode;
  id?: string;
}) {
  return (
    <section
      id={id}
      tabIndex={id ? -1 : undefined}
      className="appfire-article-box"
    >
      <h2>{title}</h2>
      <div className="appfire-box-content">{children}</div>
    </section>
  );
}

export function CustomArticleBoxes({
  site,
  entry,
  view,
  after,
  shownSections,
}: {
  site: Site;
  entry: Entry;
  view: "entry" | "download" | "version";
  after: ContentBox["after"];
  shownSections?: AppSection[];
}) {
  return (
    <>
      {customBoxesAt(site, entry, after, view, shownSections).map((box, i) => (
        <ArticleBox title={box.title} key={box.id + "-" + i}>
          <ArticleBlocks blocks={box.blocks} />
        </ArticleBox>
      ))}
    </>
  );
}
