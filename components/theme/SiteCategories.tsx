"use client";

import {
  categoryKey,
  resolvedCategoryNames,
  siteCategoryNames,
} from "@/lib/categories";
import { CategoryManager } from "./CategoryManager";
import type { AppfireOptions, Entry, Site } from "@/lib/types";
import { CheckOption, Checklist, CountInput, Setting } from "./PanelFields";

interface Props {
  site: Site;
  entries: Entry[];
  options: AppfireOptions;
  onChange: (patch: Partial<AppfireOptions>) => void;
}

export function SiteCategories({ site, entries, options, onChange }: Props) {
  const names = siteCategoryNames(
    { ...site, theme: { ...site.theme, appfire: options } },
    entries
  );
  const choices = names.map((name) => ({ id: name, name }));
  const canonical = new Map(names.map((name) => [categoryKey(name), name]));
  function selected(values: string[]) {
    return [
      ...new Set(
        resolvedCategoryNames(options, values).map(
          (name) => canonical.get(categoryKey(name)) || name
        )
      ),
    ];
  }
  return (
    <>
      <CategoryManager options={options} names={names} onChange={onChange} />
      <Setting
        label="Homepage category sections"
        help="Select and order the sections below the latest apps. A section appears when it has a published app."
      >
        <Checklist
          label="Homepage category sections"
          values={selected(options.homeCategories)}
          items={choices}
          max={50}
          emptyText="Add a site category above or assign a category to a post."
          onChange={(homeCategories) => onChange({ homeCategories })}
        />
      </Setting>
      <Setting label="Apps per category">
        <CountInput
          label="Apps per category"
          value={options.categoryLimit}
          min={1}
          max={30}
          onChange={(categoryLimit) => onChange({ categoryLimit })}
        />
      </Setting>
      <Setting label="Category bar">
        <CheckOption
          label="Show category bar"
          checked={options.categoryBar}
          onChange={(categoryBar) => onChange({ categoryBar })}
        />
      </Setting>
      <Setting
        label="Category bar items"
        help="Choose the categories shown in the bar. Leave the selection empty to use the automatic list."
      >
        <Checklist
          label="Category bar items"
          values={selected(options.categories)}
          items={choices}
          max={50}
          emptyText="Add a site category above or assign a category to a post."
          onChange={(categories) => onChange({ categories })}
        />
      </Setting>
    </>
  );
}
