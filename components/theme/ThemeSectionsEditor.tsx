"use client";

import { useRef, useState } from "react";
import { Check, Pencil, Trash2 } from "lucide-react";
import { Dropdown } from "@/components/ui/Dropdown";
import type { AppfireOptions, ThemeLabel } from "@/lib/types";
import { themeSectionKeys, themeSectionNames } from "@/lib/theme-sections";
import { Setting } from "./PanelFields";

export function ThemeSectionsEditor({
  options,
  onChange,
}: {
  options: AppfireOptions;
  onChange: (patch: Partial<AppfireOptions>) => void;
}) {
  const [editing, setEditing] = useState<ThemeLabel | null>(null);
  const [restoreChoice, setRestoreChoice] = useState<ThemeLabel | null>(null);
  const editButtons = useRef(new Map<ThemeLabel, HTMLButtonElement>());
  const restoreSelect = useRef<HTMLButtonElement>(null);
  const removed = options.removedThemeSections ?? [];
  const active = themeSectionKeys.filter((key) => !removed.includes(key));
  const toRestore = restoreChoice && removed.includes(restoreChoice) ? restoreChoice : removed[0];

  function finishEdit(key: ThemeLabel) {
    setEditing(null);
    editButtons.current.get(key)?.focus();
  }
  function remove(key: ThemeLabel) {
    const index = active.indexOf(key);
    const next = active[index + 1] ?? active[index - 1];
    if (next) editButtons.current.get(next)?.focus();
    else restoreSelect.current?.focus();
    if (editing === key) setEditing(null);
    setRestoreChoice(key);
    onChange({ removedThemeSections: [...removed, key] });
  }
  function restore() {
    if (!toRestore) return;
    onChange({ removedThemeSections: removed.filter((key) => key !== toRestore) });
    setRestoreChoice(null);
    requestAnimationFrame(() => editButtons.current.get(toRestore)?.focus());
  }
  return (
    <Setting label="Texts" help="Edit a title or remove its section from this website. Restored sections use their previous title and display settings.">
      {active.length > 0 && (
        <ul className="wp-theme-sections">
          {active.map((key) => {
            const name = themeSectionNames[key];
            const title = options.labels[key];
            const open = editing === key;
            return (
              <li key={key}>
                <div className="wp-theme-section-row">
                  <div className="wp-theme-section-title">
                    <strong>{title || name}</strong>
                    {title && title.toLowerCase() !== name.toLowerCase() && <small>{name}</small>}
                  </div>
                  <button
                    className="icon-button"
                    type="button"
                    ref={(button) => {
                      if (button) editButtons.current.set(key, button);
                      else editButtons.current.delete(key);
                    }}
                    aria-label={`${open ? "Done editing" : "Edit"} ${name}`}
                    title={open ? "Done editing" : "Edit title"}
                    aria-expanded={open}
                    onClick={() => open ? finishEdit(key) : setEditing(key)}
                  >
                    {open ? <Check size={16} /> : <Pencil size={16} />}
                  </button>
                  <button
                    className="icon-button theme-destructive"
                    type="button"
                    aria-label={`Delete ${name}`}
                    title="Delete section"
                    onClick={() => remove(key)}
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
                {open && (
                  <label className="wp-widget-field wp-theme-section-field">
                    Section text
                    <input
                      autoFocus
                      aria-label={name + " text"}
                      className="cms-input"
                      maxLength={150}
                      value={title}
                      onChange={(e) => onChange({ labels: { ...options.labels, [key]: e.target.value } })}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                          e.preventDefault();
                          finishEdit(key);
                        }
                      }}
                    />
                  </label>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {removed.length > 0 && (
        <div className="wp-widget-add wp-theme-section-restore">
          <Dropdown
            ref={restoreSelect}
            className="cms-select"
            aria-label="Section to restore"
            value={toRestore}
            onValueChange={(value) => setRestoreChoice(value as ThemeLabel)}
            options={removed.map((key) => ({ value: key, label: themeSectionNames[key] }))}
          />
          <button className="btn secondary" type="button" onClick={restore}>Restore section</button>
        </div>
      )}
    </Setting>
  );
}
