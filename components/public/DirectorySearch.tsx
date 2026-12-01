"use client";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Gamepad2 } from "lucide-react";
import { ThemeIcon } from "./ThemeIcon";
import { ReaderImage } from "./ReaderImage";
import type { Site } from "@/lib/types";
import { getAppfireOptions } from "@/lib/theme-defaults";
import { defaultThemeLabels, themeSectionNames } from "@/lib/theme-sections";
import { ContentLink, type LocalNavigation } from "./DirectoryLinks";
import { appTitle, matchesSearch, searchScopeParams, sitePath, type DirectoryTarget, type EntrySummary } from "./paths";

export function DirectorySearch({
  site,
  entries,
  navigate,
  large = false,
  value = "",
  searchTarget,
}: {
  site: Site;
  entries: EntrySummary[];
  navigate?: LocalNavigation;
  large?: boolean;
  value?: string;
  searchTarget: DirectoryTarget;
}) {
  const [query, setQuery] = useState(value),
    [suggestionsOpen, setSuggestionsOpen] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const options = getAppfireOptions(site.theme),
    id = useId();
  const searchLabel = options.labels.search || defaultThemeLabels.search;
  const show =
    options.instantSearch &&
    suggestionsOpen &&
    query.trim().length > 0;
  useEffect(() => {
    if (!show) return;
    function dismissOutside(event: Event) {
      if (event.target instanceof Node && !form.current?.contains(event.target))
        setSuggestionsOpen(false);
    }
    // A tap on a link can blur the input before the browser dispatches its click.
    document.addEventListener("pointerdown", dismissOutside, true);
    document.addEventListener("focusin", dismissOutside, true);
    return () => {
      document.removeEventListener("pointerdown", dismissOutside, true);
      document.removeEventListener("focusin", dismissOutside, true);
    };
  }, [show]);
  const results = show
    ? entries
        .filter(
          (e) =>
            e.status === "published" &&
            e.siteId === site.id &&
            e.type === "post" && e.postKind === "app" && matchesSearch(e, query),
        )
        .slice(0, 5)
    : [];
  function openPreviewResult(entry: EntrySummary | null) {
    setSuggestionsOpen(false);
    navigate?.(entry);
  }
  function submit(event: FormEvent) {
    const term = query.trim();
    if (!term) {
      event.preventDefault();
      form.current?.querySelector<HTMLInputElement>("input[type=search]")?.focus();
      return;
    }
    if (navigate) {
      event.preventDefault();
      navigate(null, { ...searchTarget, q: term });
    }
    setSuggestionsOpen(false);
  }
  return (
    <form
      ref={form}
      className={`ap-search${large ? " ap-search-lg" : ""}`}
      action={sitePath(site)}
      method="get"
      role="search"
      onSubmit={submit}
      onKeyDown={(e) => {
        if (e.key === "Escape" && show) {
          e.preventDefault();
          form.current?.querySelector<HTMLInputElement>("input[type=search]")?.focus();
          setSuggestionsOpen(false);
        }
      }}
    >
      {Array.from(searchScopeParams(searchTarget), ([name, content]) => (
        <input key={name} type="hidden" name={name} value={content} />
      ))}
      <input
        autoComplete="off"
        aria-label={searchLabel}
        aria-controls={show ? id : undefined}
        name="q"
        type="search"
        required
        placeholder={searchLabel}
        value={query}
        maxLength={300}
        onFocus={() => setSuggestionsOpen(true)}
        onClick={() => setSuggestionsOpen(true)}
        onChange={(e) => {
          setQuery(e.target.value);
          setSuggestionsOpen(true);
        }}
      />
      <button
        aria-label={
          searchLabel === defaultThemeLabels.search
            ? themeSectionNames.search
            : searchLabel
        }
        type="submit"
      >
        <ThemeIcon name="magnifying-glass" />
      </button>
      {show && (
        <div id={id} className="ap-suggestions">
          {results.length ? (
            results.map((entry) => (
              <ContentLink
                site={site}
                key={entry.id}
                entry={entry}
                navigate={navigate && openPreviewResult}
              >
                {entry.coverImage ? (
                  <ReaderImage variant="icon" sizes="34px" src={entry.coverImage} alt="" width={34} height={34} />
                ) : (
                  <Gamepad2 size={24} />
                )}
                <span>{appTitle(entry)}</span>
              </ContentLink>
            ))
          ) : (
            <p>No apps on this page match your search.</p>
          )}
        </div>
      )}
    </form>
  );
}
