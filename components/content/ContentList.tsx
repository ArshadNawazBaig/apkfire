"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FileText,
  File,
  ListFilter,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { Dropdown } from "@/components/ui/Dropdown";
import { categoryKey, uniqueCategoryNames } from "@/lib/categories";
import type { Entry, Site } from "@/lib/types";
import "@/styles/editor.css";

interface ContentListProps {
  site: Site;
  entries: Entry[];
  kind: Entry["type"];
  onCreate: () => void;
  onEdit: (entry: Entry) => void;
  onDelete?: (entry: Entry) => Promise<void>;
}

export function EntryStatus({ status }: { status: Entry["status"] }) {
  return (
    <span className={`cms-status cms-status--${status}`}>
      <i />
      {status === "published" ? "Published" : "Draft"}
    </span>
  );
}

function DeleteDialog({
  entry,
  onClose,
  onDelete,
}: {
  entry: Entry;
  onClose: () => void;
  onDelete: () => Promise<void>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  async function confirmDelete() {
    setIsDeleting(true);
    try {
      await onDelete();
      onClose();
    } catch (issue) {
      setError(issue instanceof Error ? issue.message : "The item could not be deleted. Please try again.");
      setIsDeleting(false);
    }
  }
  return (
    <dialog
      ref={dialog}
      className="cms-dialog"
      aria-labelledby="cms-delete-title"
      onCancel={(ev) => {
        ev.preventDefault();
        if (!isDeleting) onClose();
      }}
    >
      <div className="cms-dialog-heading">
        <h2 id="cms-delete-title">Delete {entry.type}?</h2>
      </div>
      <p>“{entry.title}” will be permanently removed from this website.</p>
      {error && (
        <p role="alert" className="cms-error">
          {error}
        </p>
      )}
      <footer>
        <button
          type="button"
          className="cms-btn"
          disabled={isDeleting}
          onClick={onClose}
        >
          Cancel
        </button>
        <button
          type="button"
          className="cms-btn cms-btn-danger"
          disabled={isDeleting}
          onClick={confirmDelete}
        >
          {isDeleting ? "Deleting…" : "Delete"}
        </button>
      </footer>
    </dialog>
  );
}

const PAGE_SIZE = 10;

function categoryOptionValue(name: string) {
  return `category:${categoryKey(name)}`;
}

export function ContentList({
  site,
  entries,
  kind,
  onCreate,
  onEdit,
  onDelete,
}: ContentListProps) {
  const [status, setStatus] = useState<"all" | Entry["status"]>("all");
  const [category, setCategory] = useState("all");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const [deleting, setDeleting] = useState<Entry | null>(null);
  const title = kind === "post" ? "Posts" : "Pages";
  const TypeIcon = kind === "post" ? FileText : File;
  const selected = useMemo(
    () =>
      entries.filter((entry) => entry.siteId === site.id && entry.type === kind),
    [entries, site.id, kind],
  );
  const categoryOptions = useMemo(() => {
    const options = [{ value: "all", label: "All categories" }];
    if (kind !== "post") return options;
    const names = selected.map((entry) => entry.category);
    if (names.some((name) => !categoryKey(name))) {
      options.push({ value: categoryOptionValue(""), label: "Uncategorized" });
    }
    return options.concat(
      uniqueCategoryNames(names)
        .sort((a, b) => a.localeCompare(b))
        .map((name) => ({
          value: categoryOptionValue(name),
          label: name,
          group: "Assigned categories",
        })),
    );
  }, [kind, selected]);
  const activeCategory = categoryOptions.some((option) => option.value === category)
    ? category
    : "all";
  const categoryEntries = useMemo(
    () =>
      activeCategory === "all"
        ? selected
        : selected.filter((entry) => categoryOptionValue(entry.category) === activeCategory),
    [selected, activeCategory],
  );
  const searchTerm = query.trim().toLowerCase();
  const filtered = categoryEntries
    .filter(
      (entry) =>
        (status === "all" || entry.status === status) &&
        [entry.title, entry.slug, entry.category].some((field) =>
          field.toLowerCase().includes(searchTerm),
        ),
    )
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const maxPage = Math.max(0, Math.ceil(filtered.length / PAGE_SIZE) - 1);
  const currentPage = Math.min(page, maxPage);
  const items = filtered.slice(
    currentPage * PAGE_SIZE,
    (currentPage + 1) * PAGE_SIZE,
  );
  function clearFilters() {
    setStatus("all");
    setCategory("all");
    setQuery("");
    setPage(0);
  }
  return (
    <section className="cms-workview">
      <header className="cms-view-header">
        <div>
          <h1>{title}</h1>
          <p>
            {kind === "post"
              ? "Write and manage stories, reviews, and guides"
              : "Build and manage the pages"}{" "}
            for {site.name}.
          </p>
        </div>
        <button
          type="button"
          className="cms-btn cms-btn-primary"
          onClick={onCreate}
        >
          <Plus size={17} />
          New {kind}
        </button>
      </header>
      <div className="cms-card cms-content-collection">
        <div className="cms-list-toolbar">
          <div
            className="cms-tabs"
            role="group"
            aria-label={`Filter ${title.toLowerCase()} by status`}
          >
            {(["all", "published", "draft"] as const).map((item) => (
              <button
                key={item}
                type="button"
                aria-pressed={status === item}
                onClick={() => {
                  setStatus(item);
                  setPage(0);
                }}
              >
                {item === "all"
                  ? "All"
                  : item === "draft"
                    ? "Drafts"
                    : "Published"}
                <span>
                  {item === "all"
                    ? categoryEntries.length
                    : categoryEntries.filter((entry) => entry.status === item).length}
                </span>
              </button>
            ))}
          </div>
          <div className="cms-list-filters">
            {kind === "post" && (
              <div className="cms-category-control" data-filtered={activeCategory !== "all" || undefined}>
                <ListFilter size={16} aria-hidden="true" />
                <Dropdown
                  aria-label="Filter posts by category"
                  className="cms-select cms-category-filter"
                  value={activeCategory}
                  options={categoryOptions}
                  onValueChange={(value) => {
                    setCategory(value);
                    setPage(0);
                  }}
                />
              </div>
            )}
            <div className="cms-search">
              <Search size={16} />
              <input
                aria-label={`Search ${title.toLowerCase()}`}
                value={query}
                placeholder={`Search ${title.toLowerCase()}…`}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setPage(0);
                }}
              />
              {query && (
                <button
                  type="button"
                  className="cms-icon-btn"
                  aria-label="Clear search"
                  onClick={() => {
                    setQuery("");
                    setPage(0);
                  }}
                >
                  <X size={14} />
                </button>
              )}
            </div>
          </div>
        </div>
        {items.length > 0 ? (
          <div className="cms-list-scroll">
            <table className="cms-table">
              <thead>
                <tr>
                  <th>Title</th>
                  <th>Status</th>
                  <th>Category</th>
                  <th>Updated</th>
                  <th>
                    <span className="cms-sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {items.map((entry) => (
                  <tr key={entry.id}>
                    <td>
                      <button
                        className="cms-entry-link"
                        type="button"
                        onClick={() => onEdit(entry)}
                      >
                        {entry.coverImage ? (
                          <img
                            alt=""
                            src={entry.coverImage}
                            className="cms-entry-thumb"
                          />
                        ) : (
                          <span className="cms-entry-thumb cms-thumb-empty">
                            <TypeIcon size={20} />
                          </span>
                        )}
                        <span>
                          <strong>{entry.title}</strong>
                          <small>/{entry.slug}</small>
                        </span>
                      </button>
                    </td>
                    <td>
                      <EntryStatus status={entry.status} />
                    </td>
                    <td>{entry.category || "—"}</td>
                    <td>
                      <time dateTime={entry.updatedAt}>
                        {new Date(entry.updatedAt).toLocaleDateString("en-US", {
                          month: "short",
                          day: "numeric",
                          year: "numeric",
                        })}
                      </time>
                    </td>
                    <td>
                      <div className="cms-row-tools">
                        {entry.status === "published" && (
                          <a
                            className="cms-icon-btn"
                            title="Open published content"
                            aria-label={`Open ${entry.title} on the public site`}
                            target="_blank"
                            rel="noreferrer"
                            href={`/sites/${encodeURIComponent(site.slug)}/${encodeURIComponent(entry.slug)}`}
                          >
                            <ExternalLink size={16} />
                          </a>
                        )}
                        {onDelete && (
                          <button
                            className="cms-icon-btn danger"
                            type="button"
                            title="Delete"
                            aria-label={`Delete ${entry.title}`}
                            onClick={() => setDeleting(entry)}
                          >
                            <Trash2 size={16} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="cms-empty">
            <span>
              <TypeIcon size={26} />
            </span>
            <h2>
              {selected.length
                ? `No matching ${title.toLowerCase()}`
                : `Your first ${kind} starts here`}
            </h2>
            <p>
              {selected.length
                ? "Try a different search or clear your filters."
                : `Create a ${kind} for ${site.name} and publish it when you're ready.`}
            </p>
            <button
              type="button"
              className="cms-btn"
              onClick={selected.length ? clearFilters : onCreate}
            >
              {selected.length ? "Clear filters" : `Create ${kind}`}
            </button>
          </div>
        )}
        <div className="cms-list-footer">
          <span>
            {filtered.length
              ? `${currentPage * PAGE_SIZE + 1}–${Math.min((currentPage + 1) * PAGE_SIZE, filtered.length)} of ${filtered.length} ${filtered.length === 1 ? kind : title.toLowerCase()}`
              : `0 ${title.toLowerCase()}`}
          </span>
          {maxPage > 0 && (
            <div className="cms-pagination">
              <button
                type="button"
                className="cms-icon-btn"
                aria-label="Previous page"
                disabled={currentPage === 0}
                onClick={() => setPage(currentPage - 1)}
              >
                <ChevronLeft size={16} />
              </button>
              <button
                type="button"
                className="cms-icon-btn"
                aria-label="Next page"
                disabled={currentPage === maxPage}
                onClick={() => setPage(currentPage + 1)}
              >
                <ChevronRight size={16} />
              </button>
            </div>
          )}
        </div>
      </div>
      {deleting && onDelete && (
        <DeleteDialog
          entry={deleting}
          onClose={() => setDeleting(null)}
          onDelete={() => onDelete(deleting)}
        />
      )}
    </section>
  );
}
