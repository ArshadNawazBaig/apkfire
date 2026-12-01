"use client";
import {
  ChevronRight,
  Code2,
  FileSearch,
  Globe2,
  MessageSquareText,
  ScanSearch,
} from "lucide-react";
import { useState } from "react";
import { Dropdown } from "@/components/ui/Dropdown";
import type { Entry, Site } from "@/lib/types";
import type { Go } from "./navigation";
import { ScreenHeading } from "./UI";
export function SeoCenter({
  site,
  entries,
  go,
}: {
  site: Site;
  entries: Entry[];
  go: Go;
}) {
  const [filter, setFilter] = useState<"all" | "review">("all");
  const published = entries.filter((e) => e.status === "published");
  const checks = (e: Entry) => [
    !!(e.seo.title || e.title).trim(),
    !!(e.seo.description || e.excerpt).trim(),
    !e.seo.noindex,
  ];
  const ready = (e: Entry) => checks(e).every(Boolean);
  const review = published.filter((e) => !ready(e));
  const cards = [
    {
      title: "Indexable content",
      value: published.filter((e) => !e.seo.noindex).length,
      Icon: Globe2,
      tint: "mint",
    },
    {
      title: "Search descriptions",
      value: published.filter((e) => (e.seo.description || e.excerpt).trim())
        .length,
      Icon: FileSearch,
      tint: "blue",
    },
    {
      title: "Pages with answers",
      value: published.filter((e) =>
        e.blocks.some(
          (b) => b.type === "faq" && b.text.trim() && b.answer?.trim(),
        ),
      ).length,
      Icon: MessageSquareText,
      tint: "violet",
    },
  ];
  return (
    <>
      <ScreenHeading
        title="SEO center"
        description={
          "Review search metadata and answer coverage for " + site.name + "."
        }
      />
      <div className="seo-metrics">
        {cards.map(({ title, value, Icon, tint }) => (
          <div className="studio-panel seo-metric" key={title}>
            <span className={"quick-icon " + tint}>
              <Icon size={19} />
            </span>
            <div>
              <strong>{value}</strong>
              <small>{title}</small>
            </div>
          </div>
        ))}
      </div>
      <section className="studio-panel">
        <div className="panel-title">
          <h2>Published content</h2>
          <Dropdown
            aria-label="Filter search checks"
            value={filter}
            onValueChange={(value) => setFilter(value as typeof filter)}
            options={[
              { value: "all", label: "All content" },
              { value: "review", label: `Needs review (${review.length})` },
            ]}
          />
        </div>
        <div className="audit-list">
          {(filter === "all" ? published : review).map((e) => (
            <button
              key={e.id}
              onClick={() =>
                go(e.type === "post" ? "post-editor" : "page-editor", {
                  entry: e.id,
                })
              }
            >
              <span className="audit-symbol">
                <ScanSearch size={18} />
              </span>
              <span>
                <strong>{e.title}</strong>
                <small>
                  {e.seo.noindex
                    ? "Indexing disabled"
                    : !(e.seo.description || e.excerpt).trim()
                      ? "Add a search description"
                      : e.seo.description || e.excerpt}
                </small>
              </span>
              <span
                className={
                  "studio-status " + (ready(e) ? "published" : "draft")
                }
              >
                {ready(e) ? "Ready" : "Review"}
              </span>
              <ChevronRight size={15} />
            </button>
          ))}
          {!(filter === "all" ? published : review).length && (
            <p className="inner-empty">
              {filter === "review"
                ? "All published items have a title, description and indexing enabled."
                : "Published content will appear here."}
            </p>
          )}
        </div>
      </section>
      <div className="studio-panel seo-output">
        <Code2 size={21} />
        <div>
          <h2>Search engine files</h2>
          <p>Inspect the generated sitemap and crawler rules.</p>
        </div>
        <a
          className="btn secondary"
          href="/sitemap.xml"
          target="_blank"
          rel="noreferrer"
        >
          Sitemap
        </a>
        <a
          className="btn secondary"
          href="/robots.txt"
          target="_blank"
          rel="noreferrer"
        >
          Robots.txt
        </a>
      </div>
    </>
  );
}
