"use client";

import { useId, useRef, useState, type FormEvent } from "react";
import { Check, Pencil, Plus, Trash2, Undo2 } from "lucide-react";
import {
  categoryKey,
  categoryName,
  changeSiteCategory,
  maxCategoryLength,
} from "@/lib/categories";
import type { AppfireOptions } from "@/lib/types";
import { Setting } from "./PanelFields";

interface Props {
  options: AppfireOptions;
  names: string[];
  onChange: (patch: Partial<AppfireOptions>) => void;
}

export function CategoryManager({ options, names, onChange }: Props) {
  const [name, setName] = useState("");
  const [filter, setFilter] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [newName, setNewName] = useState("");
  const [addError, setAddError] = useState("");
  const [rowError, setRowError] = useState<{
    name: string;
    message: string;
  } | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const addField = useRef<HTMLInputElement>(null);
  const table = useRef<HTMLTableElement>(null);
  const addErrorId = useId();
  const rowErrorId = useId();
  const editFormId = useId();
  const needle = categoryKey(filter);
  const visible = names
    .filter((item) => categoryKey(item).includes(needle))
    .sort((a, b) => a.localeCompare(b));

  function focusRow(next: string) {
    requestAnimationFrame(() => {
      const button = Array.from(
        table.current?.querySelectorAll<HTMLButtonElement>(
          "button[data-category]"
        ) || []
      ).find((button) => button.dataset.category === next);
      if (button) button.focus();
      else addField.current?.focus();
    });
  }
  function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const normalized = categoryName(name);
    const result = changeSiteCategory(options, names, {
      type: "add",
      name: normalized,
    });
    if (!result.patch) {
      setAddError(result.error);
      return;
    }
    onChange(result.patch);
    setName("");
    setAddError("");
    if (!categoryKey(normalized).includes(needle)) setFilter("");
    setAnnouncement(normalized + " added.");
  }
  function edit(item: string) {
    setEditing(item);
    setNewName(item);
    setRowError(null);
  }
  function cancel() {
    const previous = editing;
    setEditing(null);
    setRowError(null);
    if (previous) focusRow(previous);
  }
  function rename(event: FormEvent<HTMLFormElement>, item: string) {
    event.preventDefault();
    const normalized = categoryName(newName);
    if (item === normalized) {
      cancel();
      return;
    }
    const result = changeSiteCategory(options, names, {
      type: "rename",
      name: item,
      to: normalized,
    });
    if (!result.patch) {
      setRowError({ name: item, message: result.error });
      return;
    }
    onChange(result.patch);
    setEditing(null);
    setRowError(null);
    if (!categoryKey(normalized).includes(needle)) setFilter("");
    setAnnouncement(item + " renamed to " + normalized + ".");
    focusRow(normalized);
  }
  function remove(item: string) {
    const result = changeSiteCategory(options, names, {
      type: "delete",
      name: item,
    });
    if (!result.patch) {
      setRowError({ name: item, message: result.error });
      return;
    }
    const nearby =
      visible[visible.indexOf(item) + 1] || visible[visible.indexOf(item) - 1];
    onChange(result.patch);
    setRowError(null);
    if (editing === item) setEditing(null);
    setAnnouncement(item + " removed.");
    if (nearby) focusRow(nearby);
    else addField.current?.focus();
  }

  return (
    <Setting
      label="Site categories"
      help="Edit the default categories and your own. Save changes applies the updates to this website."
    >
      <form className="wp-add-category" onSubmit={add}>
        <input
          ref={addField}
          className="cms-input"
          aria-label="New category name"
          placeholder="New category name"
          maxLength={maxCategoryLength}
          value={name}
          onChange={(event) => {
            setName(event.target.value);
            setAddError("");
          }}
          aria-invalid={Boolean(addError)}
          aria-describedby={addError ? addErrorId : undefined}
        />
        <button type="submit" className="btn secondary">
          <Plus size={15} aria-hidden /> Add category
        </button>
      </form>
      {addError && (
        <p className="wp-category-error" role="alert" id={addErrorId}>
          {addError}
        </p>
      )}
      {(names.length > 8 || filter) && (
        <input
          className="cms-input wp-category-filter"
          aria-label="Filter categories"
          placeholder="Filter categories…"
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
        />
      )}
      {names.length > 0 ? (
        <div className="wp-category-scroll">
          <table
            ref={table}
            className="wp-category-table"
            aria-label="Site categories"
          >
            <thead>
              <tr>
                <th scope="col">Category</th>
                <th scope="col">Actions</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((item) => (
                <tr key={item}>
                  <td>
                    {editing === item ? (
                      <form
                        id={editFormId}
                        className="wp-rename-category"
                        onSubmit={(event) => rename(event, item)}
                      >
                        <input
                          className="cms-input"
                          autoFocus
                          aria-label={"New name for " + item}
                          value={newName}
                          maxLength={maxCategoryLength}
                          onChange={(event) => {
                            setNewName(event.target.value);
                            setRowError(null);
                          }}
                          onKeyDown={(event) => {
                            if (event.key === "Escape") {
                              event.preventDefault();
                              cancel();
                            }
                          }}
                          aria-invalid={rowError?.name === item}
                          aria-describedby={
                            rowError?.name === item ? rowErrorId : undefined
                          }
                        />
                      </form>
                    ) : (
                      item
                    )}
                    {rowError?.name === item && (
                      <p
                        role="alert"
                        id={rowErrorId}
                        className="wp-category-error"
                      >
                        {rowError.message}
                      </p>
                    )}
                  </td>
                  <td>
                    <div className="wp-category-actions">
                      {editing === item ? (
                        <>
                          <button
                            key="apply"
                            type="submit"
                            className="icon-button"
                            title="Apply rename"
                            form={editFormId}
                            aria-label={"Apply rename for " + item}
                          >
                            <Check size={16} />
                          </button>
                          <button type="button" className="icon-button" aria-label="Cancel rename" title="Cancel rename" onClick={cancel}>
                            <Undo2 size={16} />
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            key="edit"
                            type="button"
                            className="icon-button"
                            title="Edit category"
                            data-category={item}
                            aria-label={"Edit " + item}
                            onClick={(event) => {
                              event.preventDefault();
                              edit(item);
                            }}
                          >
                            <Pencil size={16} />
                          </button>
                          <button
                            type="button"
                            className="icon-button theme-destructive"
                            title="Delete category"
                            aria-label={"Delete " + item}
                            onClick={() => remove(item)}
                          >
                            <Trash2 size={16} />
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {!visible.length && (
                <tr>
                  <td colSpan={2}>No matching categories.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="ap-muted">Add your first category above.</p>
      )}
      <span role="status" className="cms-sr-only">
        {announcement}
      </span>
    </Setting>
  );
}
