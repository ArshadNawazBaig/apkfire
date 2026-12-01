import type { Entry, Site } from "@/lib/types";
import { getAppfireOptions } from "@/lib/theme-defaults";
import { CustomArticleBoxes } from "./app-detail/ArticleBox";
import { SocialShare } from "./app-detail/AppIntro";
import {
  ContentLink,
  DirectoryLink,
  type LocalNavigation,
} from "./DirectoryLinks";
import { ArticleBlocks } from "./ArticleBlocks";
import { ThemeIcon } from "./ThemeIcon";

export function EditorialStory({
  site,
  entry,
  navigate,
  canonical,
}: {
  site: Site;
  entry: Entry;
  navigate?: LocalNavigation;
  canonical?: string;
}) {
  const o = getAppfireOptions(site.theme);
  const date = entry.publishedAt || entry.createdAt;
  const blog = entry.type === "post";
  const shared = {
    site,
    entry,
    view: "entry" as const,
    shownSections: ["description" as const],
  };
  const imageAlreadyInBody = entry.blocks.some(
    (b) => b.type === "image" && b.url === entry.coverImage,
  );
  return (
    <article className="appfire-editorial">
      <nav aria-label="Breadcrumb" className="appfire-crumbs">
        <ContentLink site={site} navigate={navigate}>
          Home
        </ContentLink>
        <span>/</span>
        {blog && (
          <DirectoryLink
            site={site}
            target={{ section: "blog" }}
            navigate={navigate}
          >
            Blog
          </DirectoryLink>
        )}
      </nav>
      <h1>{entry.title}</h1>
      <div className="appfire-byline">
        <span>
          <ThemeIcon name="calendar" />{" "}
          <time dateTime={date}>
            {new Date(date).toLocaleDateString("en-US", {
              month: "long",
              day: "numeric",
              year: "numeric",
              timeZone: "UTC",
            })}
          </time>
        </span>
        {entry.author && (
          <span>
            <ThemeIcon name="user" /> {entry.author}
          </span>
        )}
        {blog && entry.category && (
          <span>
            <ThemeIcon name="folder" />{" "}
            <DirectoryLink
              site={site}
              target={{ section: "blog", category: entry.category }}
              navigate={navigate}
            >
              {entry.category}
            </DirectoryLink>
          </span>
        )}
        {blog && o.comments === "native" && (
          <a href="#reader-comments">
            <ThemeIcon name="comments" /> Comments
          </a>
        )}
      </div>
      {o.showShare && (
        <SocialShare
          site={site}
          entry={entry}
          canonical={canonical}
          colors={o.shareColors}
        />
      )}
      <CustomArticleBoxes {...shared} after="top" />
      {entry.excerpt && <p className="appfire-intro-copy">{entry.excerpt}</p>}
      {entry.coverImage && !imageAlreadyInBody && (
        <img src={entry.coverImage} className="appfire-blog-cover" alt="" />
      )}
      <ArticleBlocks blocks={entry.blocks} />
      <CustomArticleBoxes {...shared} after="description" />
      <CustomArticleBoxes {...shared} after="bottom" />
    </article>
  );
}
