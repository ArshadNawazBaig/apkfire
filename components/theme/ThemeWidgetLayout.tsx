"use client";

import { useId, useState } from "react";
import { ArrowDown, ArrowUp, ChevronDown, Plus, Trash2 } from "lucide-react";
import { Dropdown } from "@/components/ui/Dropdown";
import {
  maxCatalogCategories,
  resolvedCategoryNames,
  siteCategoryNames,
} from "@/lib/categories";
import { maxPostWidgetItems } from "@/lib/post-sidebar";
import type {
  AppfireOptions,
  Entry,
  PostSidebarWidget,
  Site,
} from "@/lib/types";
import { Checklist, Choice, TextInput } from "./PanelFields";

interface WidgetSources {
  options: AppfireOptions;
  site: Site;
  apps: Entry[];
}

function AppPicker({
  apps,
  selected,
  onChange,
}: {
  apps: Entry[];
  selected: string[];
  onChange: (ids: string[]) => void;
}) {
  const [search, setSearch] = useState("");
  const query = search.trim().toLowerCase();
  const choices = apps.map((app) => ({
    id: app.id,
    name: app.blocks.find((block) => block.type === "game")?.text || app.title,
    title: app.title,
    slug: app.slug,
  }));
  const counts = new Map<string, number>();
  for (const app of choices) counts.set(app.name, (counts.get(app.name) ?? 0) + 1);
  const items = choices
    .filter(
      (app) =>
        selected.includes(app.id) ||
        [app.name, app.title, app.slug].some((s) => s.toLowerCase().includes(query)),
    )
    .map((app) => ({
      id: app.id,
      name: counts.get(app.name) === 1 ? app.name : `${app.name} (/${app.slug})`,
    }));
  return (
    <>
      <label className="wp-widget-field">
        Search apps
        <input
          className="cms-input"
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      </label>
      <Checklist
        label="Apps to display"
        items={items}
        values={selected}
        onChange={onChange}
        max={maxPostWidgetItems}
        emptyText={
          query ? "No matching apps." : "Publish an app to add it here."
        }
      />
    </>
  );
}

type ThemeWidget<K extends string> = Omit<PostSidebarWidget, "kind"> & { kind: K };

function WidgetFields<K extends string>({
  widget,
  location,
  defaultTitle,
  options,
  site,
  apps,
  onChange,
}: WidgetSources & {
  widget: ThemeWidget<K>;
  location: "sidebar" | "footer";
  defaultTitle: string;
  onChange: (patch: Partial<Omit<ThemeWidget<K>, "kind">>) => void;
}) {
  const { kind } = widget;
  if (kind === "ad")
    return (
      <p className="wp-note">
        Choose the sidebar banner in Advertisements → Sidebar.
      </p>
    );
  return (
    <>
      <label className="wp-widget-field">
        Heading
        <TextInput
          label="Heading"
          value={widget.title ?? ""}
          maxLength={150}
          placeholder={defaultTitle}
          onChange={(title) => onChange({ title })}
        />
      </label>
      {kind === "text" || kind === "about" ? (
        <label className="wp-widget-field">
          {kind === "about" ? "Description" : "Text"}
          <TextInput
            label={kind === "about" ? "Description" : "Text"}
            placeholder={kind === "about" ? site.description : undefined}
            multiline
            maxLength={5000}
            value={widget.text ?? ""}
            onChange={(text) => onChange({ text })}
          />
        </label>
      ) : kind !== "links" && (
        <label className="wp-widget-field">
          Maximum items
          <input
            className="cms-input ap-count"
            type="number"
            min={1}
            max={maxPostWidgetItems}
            step={1}
            placeholder="Automatic"
            value={widget.limit ?? ""}
            onChange={(event) =>
              onChange({
                limit:
                  event.target.value === ""
                    ? undefined
                    : event.target.valueAsNumber,
              })
            }
          />
        </label>
      )}
      {kind === "categories" && (
        <>
          <label className="wp-widget-field">
            Categories to display
            <Choice
              label="Categories to display"
              value={widget.categories ? "selected" : "auto"}
              labels={{ auto: "Automatic", selected: "Choose categories" }}
              onChange={(mode) =>
                onChange({ categories: mode === "selected" ? [] : undefined })
              }
            />
          </label>
          {widget.categories && (
            <Checklist
              label="Selected categories"
              items={siteCategoryNames(site, apps).map((name) => ({
                id: name,
                name,
              }))}
              values={resolvedCategoryNames(options, widget.categories)}
              max={maxCatalogCategories}
              onChange={(categories) => onChange({ categories })}
              emptyText="Add a site category to choose it here."
            />
          )}
        </>
      )}
      {location === "footer" && (kind === "latest" || kind === "mostViewed") && (
        <p className="wp-note">
          Choose specific apps to set their order. With no selection, this column uses
          {kind === "latest" ? " the site's latest apps." : " the site's existing ranking."}
        </p>
      )}
      {(kind === "selectedApps" || (location === "footer" && (kind === "latest" || kind === "mostViewed"))) && (
        <AppPicker
          apps={apps}
          selected={widget.appIds ?? []}
          onChange={(appIds) => onChange({ appIds })}
        />
      )}
      {location === "sidebar" && kind === "mostViewed" && (
        <p className="wp-note">
          Shows apps from the demo catalog’s most-viewed list.
        </p>
      )}
    </>
  );
}

interface LayoutProps<K extends string> extends WidgetSources {
  location: "sidebar" | "footer";
  widgets: ThemeWidget<K>[];
  kinds: readonly K[];
  heading: (widget: ThemeWidget<K>) => string;
  onChange: (widgets: ThemeWidget<K>[]) => void;
}

export function ThemeWidgetLayout<K extends string>({
  location, widgets, kinds, heading, options, site, apps, onChange,
}: LayoutProps<K>) {
  const id = useId();
  const [expanded, setExpanded] = useState<K | null>(null);
  const [adding, setAdding] = useState<K | "">("");
  const noun = location === "footer" ? "column" : "widget";
  const available = kinds.filter((kind) => !widgets.some((widget) => widget.kind === kind));

  function kindLabel(kind: K) {
    if (kind === "about") return "About this website";
    if (kind === "links") return "Navigation links";
    return heading({ kind });
  }
  function move(index: number, step: number) {
    const next = [...widgets];
    [next[index], next[index + step]] = [next[index + step], next[index]];
    onChange(next);
  }
  function add() {
    if (!adding || !available.includes(adding)) return;
    const widget: ThemeWidget<K> = { kind: adding };
    if (location === "footer" && (adding === "latest" || adding === "mostViewed")) widget.limit = 3;
    onChange([...widgets, widget]);
    setExpanded(adding);
    setAdding("");
  }
  return (
    <div className="wp-widget-layout">
      {widgets.length === 0 && (
        <p className="wp-note">This {location} has no {noun}s.</p>
      )}
      {widgets.map((widget, index) => {
        const title = widget.title?.trim() || kindLabel(widget.kind);
        const open = expanded === widget.kind;
        return (
          <div className="wp-widget" key={widget.kind}>
            <div className="wp-widget-row">
              <button
                type="button"
                className="wp-widget-toggle"
                aria-label={`Edit ${title}`}
                aria-expanded={open}
                aria-controls={`${id}-${widget.kind}`}
                onClick={() => setExpanded(open ? null : widget.kind)}
              >
                <ChevronDown size={16} aria-hidden /> <span>{title}</span>
              </button>
              <div className="wp-widget-actions">
                <button
                  type="button"
                  className="cms-icon-btn"
                  disabled={index === 0}
                  aria-label={`Move ${title} up`}
                  title="Move up"
                  onClick={() => move(index, -1)}
                >
                  <ArrowUp size={15} />
                </button>
                <button
                  type="button"
                  className="cms-icon-btn"
                  disabled={index === widgets.length - 1}
                  aria-label={`Move ${title} down`}
                  title="Move down"
                  onClick={() => move(index, 1)}
                >
                  <ArrowDown size={15} />
                </button>
                <button
                  type="button"
                  className="cms-icon-btn"
                  aria-label={`Remove ${title}`}
                  title={`Remove ${noun}`}
                  onClick={() => {
                    onChange(widgets.filter((w) => w.kind !== widget.kind));
                    if (open) setExpanded(null);
                  }}
                >
                  <Trash2 size={15} />
                </button>
              </div>
            </div>
            <div
              id={`${id}-${widget.kind}`}
              className="wp-widget-fields"
              hidden={!open}
            >
              {open && (
                <WidgetFields
                  widget={widget}
                  location={location}
                  defaultTitle={heading({ kind: widget.kind })}
                  options={options}
                  site={site}
                  apps={apps}
                  onChange={(patch) =>
                    onChange(
                      widgets.map((w) =>
                        w.kind === widget.kind ? { ...w, ...patch } : w,
                      ),
                    )
                  }
                />
              )}
            </div>
          </div>
        );
      })}
      {available.length > 0 && (
        <div className="wp-widget-add">
          <Dropdown
            className="cms-select"
            aria-label={location === "footer" ? "Column to add" : "Widget to add"}
            value={adding}
            onValueChange={(value) => setAdding(value as K | "")}
            options={[
              { value: "", label: `Choose a ${noun}` },
              ...available.map((kind) => ({
                value: kind,
                label: kindLabel(kind),
              })),
            ]}
          />
          <button
            type="button"
            className="btn secondary"
            disabled={!adding}
            onClick={add}
          >
            <Plus size={15} aria-hidden /> Add {noun}
          </button>
        </div>
      )}
    </div>
  );
}
