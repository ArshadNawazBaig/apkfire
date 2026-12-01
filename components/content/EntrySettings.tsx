"use client";

import { useEffect, useState } from "react";
import { Globe2, ImageIcon, Search, SlidersHorizontal, X } from "lucide-react";
import { Dropdown } from "@/components/ui/Dropdown";
import type { Entry, MediaAsset, Seo, Site } from "@/lib/types";
import { forEntrySection, MediaPicker, type MediaUpload } from "./MediaPicker";
import { PostFormat } from "./PostFormat";
import { EntryAds } from "./CustomBoxes";

interface Props {
  site: Site;
  draft: Entry;
  categories: string[];
  onChange: (patch: Partial<Entry>) => void;
  onSlugChange: (value: string) => void;
  media: MediaAsset[];
  onUpload?: MediaUpload;
}

export function EntrySettings({
  site,
  draft,
  categories,
  onChange,
  onSlugChange,
  media,
  onUpload,
}: Props) {
  const [section, setSection] = useState<"details" | "seo">("details");
  const [choosingCover, setChoosingCover] = useState(false);
  const [host, setHost] = useState("");
  useEffect(() => {
    setHost(window.location.host);
  }, []);
  let snippetUrl = [host, "sites", site.slug, draft.slug || "your-url"]
    .filter(Boolean)
    .join(" › ");
  if (draft.seo.canonical) {
    try {
      const canonical = new URL(draft.seo.canonical);
      if (["http:", "https:"].includes(canonical.protocol))
        snippetUrl = [
          canonical.host,
          ...canonical.pathname.split("/").filter(Boolean),
        ].join(" › ");
    } catch {
      /* The editable preview keeps its automatic URL while typing. */
    }
  }
  function changeSeo(patch: Partial<Seo>) {
    onChange({ seo: { ...draft.seo, ...patch } });
  }
  return (
    <aside className="cms-card cms-inspector">
      <div className="cms-inspector-nav">
        <button
          type="button"
          aria-pressed={section === "details"}
          onClick={() => setSection("details")}
        >
          <SlidersHorizontal size={15} />
          Details
        </button>
        <button
          type="button"
          aria-pressed={section === "seo"}
          onClick={() => setSection("seo")}
        >
          <Search size={15} />
          SEO
        </button>
      </div>
      {section === "details" ? (
        <div className="cms-field-stack">
          {draft.type === "post" && (
            <PostFormat entry={draft} onChange={onChange} />
          )}
          <label className="cms-label">
            URL slug
            <input
              className="cms-input"
              placeholder="your-content-url"
              maxLength={140}
              value={draft.slug}
              onChange={(e) => onSlugChange(e.target.value)}
            />
          </label>
          <label className="cms-label">
            Category
            <Dropdown
              editable
              aria-label="Category"
              className="cms-select"
              maxLength={120}
              placeholder={
                draft.type === "post" ? "e.g. Adventure" : "e.g. Site page"
              }
              value={draft.category}
              onValueChange={(category) => onChange({ category })}
              options={categories.map((name) => ({ label: name, value: name }))}
            />
          </label>
          <label className="cms-label">
            Author
            <input
              className="cms-input"
              maxLength={150}
              value={draft.author}
              onChange={(e) => onChange({ author: e.target.value })}
            />
          </label>
          <EntryAds entry={draft} onChange={onChange} />
          <div className="cms-label">
            Featured image
            {draft.coverImage ? (
              <div className="cms-cover">
                <img src={draft.coverImage} alt="Featured image" />
                <button
                  title="Remove featured image"
                  type="button"
                  className="cms-icon-btn"
                  aria-label="Remove featured image"
                  onClick={() => onChange({ coverImage: "" })}
                >
                  <X size={16} />
                </button>
              </div>
            ) : null}
            <button
              type="button"
              className="cms-btn cms-cover-btn"
              onClick={() => setChoosingCover(true)}
            >
              <ImageIcon size={15} />
              {draft.coverImage ? "Replace image" : "Choose image"}
            </button>
          </div>
          <label className="cms-label">
            Excerpt
            <textarea
              className="cms-input"
              maxLength={3500}
              placeholder="Summarize this content for readers…"
              rows={4}
              value={draft.excerpt}
              onChange={(e) => onChange({ excerpt: e.target.value })}
            />
          </label>
        </div>
      ) : (
        <div className="cms-field-stack">
          <div className="cms-search-preview">
            <span>
              <Globe2 size={14} />
              {site.name}
            </span>
            <small>{snippetUrl}</small>
            <strong>
              {draft.seo.title || draft.title || "Search result title"}
            </strong>
            <p>
              {draft.seo.description ||
                draft.excerpt ||
                "Your search description will appear here."}
            </p>
          </div>
          <label className="cms-label">
            SEO title
            <input
              className="cms-input"
              maxLength={300}
              placeholder={draft.title || "Search result title"}
              value={draft.seo.title}
              onChange={(e) => changeSeo({ title: e.target.value })}
            />
            <small>{(draft.seo.title || draft.title).length} characters</small>
          </label>
          <label className="cms-label">
            Meta description
            <textarea
              className="cms-input"
              maxLength={1500}
              rows={4}
              placeholder={
                draft.excerpt || "Describe this page in search results…"
              }
              value={draft.seo.description}
              onChange={(e) => changeSeo({ description: e.target.value })}
            />
            <small>
              {(draft.seo.description || draft.excerpt).length} characters
            </small>
          </label>
          <label className="cms-label">
            Share title
            <input
              className="cms-input"
              maxLength={250}
              placeholder={draft.seo.title || draft.title || "Link preview title"}
              value={draft.seo.shareTitle ?? ""}
              onChange={(e) => changeSeo({ shareTitle: e.target.value })}
            />
            <small>Used when this link is shared. Leave blank to use the SEO title or entry title.</small>
          </label>
          <label className="cms-label">
            Share description
            <textarea
              className="cms-input"
              maxLength={700}
              rows={3}
              placeholder={draft.seo.description || draft.excerpt || "Link preview description"}
              value={draft.seo.shareDescription ?? ""}
              onChange={(e) => changeSeo({ shareDescription: e.target.value })}
            />
            <small>Leave blank to generate the preview from the meta description, excerpt or page content.</small>
          </label>
          <label className="cms-label">
            Canonical URL
            <input
              className="cms-input"
              type="url"
              maxLength={2048}
              placeholder="https://example.com/page"
              value={draft.seo.canonical}
              onChange={(e) => changeSeo({ canonical: e.target.value })}
            />
            <small>Leave empty to use this page’s URL.</small>
          </label>
          <label className="cms-checkbox">
            <input
              type="checkbox"
              checked={draft.seo.noindex}
              onChange={(e) => changeSeo({ noindex: e.target.checked })}
            />
            <span>Hide from search engines</span>
          </label>
        </div>
      )}
      {choosingCover && (
        <MediaPicker
          media={media}
          onUpload={forEntrySection(onUpload, "cover")}
          onClose={() => setChoosingCover(false)}
          onPick={(asset) => {
            onChange({ coverImage: asset.url });
            setChoosingCover(false);
          }}
        />
      )}
    </aside>
  );
}
