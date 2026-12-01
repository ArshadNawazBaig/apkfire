"use client";
import { categoryMenuItems } from "@/components/public/category-menu";
import { Dropdown } from "@/components/ui/Dropdown";
import { CheckOption } from "./PanelFields";
import { siteCategoryNames } from "@/lib/categories";
import { entryKind } from "@/lib/theme-defaults";
import { menuIconName } from "@/components/public/ThemeIcon";
import { validMenuStructure } from "@/lib/menu-structure";
import { useState } from "react";
import { ChevronDown, ChevronUp, Plus, Trash2 } from "lucide-react";
import type {
  AppfireOptions,
  Entry,
  Site,
  MenuItem,
  MenuLocation,
} from "@/lib/types";
const places: { value: MenuLocation; label: string }[] = [
  { value: "header", label: "Header" },
  { value: "footer", label: "Footer" },
  { value: "mobile", label: "Mobile bar" },
];
const visibilitySettings = {
  header: { key: "showHeaderMenu", label: "Show header menu" },
  footer: { key: "showFooterLinks", label: "Show footer links" },
  mobile: { key: "mobileMenu", label: "Show mobile bar" },
} as const;

export function MenuEditor({
  site,
  options,
  onChange,
  entries,
  location,
}: {
  site: Site;
  options: AppfireOptions;
  onChange: (patch: Partial<AppfireOptions>) => void;
  entries: Entry[];
  location?: MenuLocation;
}) {
  const [selectedPlace, setPlace] = useState<MenuLocation>("header");
  const place = location ?? selectedPlace;
  const visibility = visibilitySettings[place];
  const visible = options[visibility.key] !== false;
  const menus = options.menus;
  const storedItems = menus[place] || [];
  const published = entries.filter(
    (e) => e.siteId === site.id && e.status === "published"
  );
  const items = categoryMenuItems(site, published, storedItems, {
    keepEmptyGroups: true,
  });
  const visibleIds = new Set(items.map((item) => item.id));
  const hiddenCount = storedItems.length - items.length;
  const preset = [
    { label: "Home", url: "/" },
    { label: "Games", url: "?section=games" },
    { label: "Blog", url: "?section=blog" },
    ...siteCategoryNames(
      site,
      published.filter((entry) => entryKind(entry) === "app")
    ).map((cat) => ({
      label: cat,
      url: "?" + new URLSearchParams({ category: cat }).toString(),
    })),
    ...published.map((e) => ({ label: e.title, url: "/" + e.slug })),
  ];
  const destinations = [
    ...preset.map(({ label, url }) => ({ label, value: url })),
    { label: "Custom address", value: "custom" },
  ];
  function replace(updated: MenuItem[]) {
    onChange({ menus: { ...menus, [place]: updated } });
  }
  function update(id: string, changes: Partial<MenuItem>) {
    replace(
      storedItems.map((item) =>
        item.id === id ? { ...item, ...changes } : item
      )
    );
  }
  function move(index: number, delta: number) {
    const from = storedItems.findIndex((item) => item.id === items[index].id);
    const to = storedItems.findIndex(
      (item) => item.id === items[index + delta].id
    );
    const next = [...storedItems];
    [next[from], next[to]] = [next[to], next[from]];
    replace(next);
  }
  function add() {
    replace([
      ...storedItems,
      { id: crypto.randomUUID(), label: "Home", url: "/" },
    ]);
  }
  return (
    <div className="cms-field-stack ap-menu-editor">
      {!location && (
        <label className="cms-label">
          Menu location
          <Dropdown
            className="cms-select"
            aria-label="Menu location"
            value={place}
            onValueChange={(value) => setPlace(value as MenuLocation)}
            options={places}
          />
        </label>
      )}
      <CheckOption
        label={visibility.label}
        checked={visible}
        onChange={(checked) => onChange({ [visibility.key]: checked })}
      />
      <p className="ap-menu-note">
        {!visible
          ? "This menu is hidden on your website. You can still edit its links here."
          : items.length
          ? "Links appear in the order shown."
          : hiddenCount
          ? "This location has no visible links."
          : place === "footer"
          ? (site.theme.appfire?.referenceCatalog
            ? "Your published pages supply the footer links until you add a custom link."
            : "Your site navigation and published pages supply the footer links until you add a custom link.")
          : "This location uses the website’s automatic navigation."}
      </p>
      {hiddenCount > 0 && (
        <button
          className="btn secondary"
          type="button"
          onClick={() => {
            const projected = new Map(items.map((item) => [item.id, item]));
            replace(
              storedItems
                .filter((item) => visibleIds.has(item.id))
                .map((item) => ({
                  ...item,
                  parentId: projected.get(item.id)?.parentId,
                }))
            );
          }}
        >
          Remove {hiddenCount} unavailable{" "}
          {hiddenCount === 1 ? "category link" : "category links"}
        </button>
      )}
      {items.map((item, index) => (
        <fieldset key={item.id} className="cms-form-group">
          <legend>{item.label || "Menu link"}</legend>
          <div className="ap-menu-actions">
            <button
              type="button"
              className="cms-icon-btn"
              aria-label={"Move " + item.label + " up"}
              disabled={index === 0}
              onClick={() => move(index, -1)}
            >
              <ChevronUp size={16} />
            </button>
            <button
              type="button"
              className="cms-icon-btn"
              aria-label={"Move " + item.label + " down"}
              disabled={index === items.length - 1}
              onClick={() => move(index, 1)}
            >
              <ChevronDown size={16} />
            </button>
            <button
              type="button"
              className="cms-icon-btn danger"
              aria-label={"Remove " + item.label}
              onClick={() =>
                replace(
                  storedItems
                    .filter((i) => i.id !== item.id)
                    .map((i) =>
                      i.parentId === item.id ? { ...i, parentId: undefined } : i
                    )
                )
              }
            >
              <Trash2 size={15} />
            </button>
          </div>
          <label className="cms-label">
            Label
            <input
              className="cms-input"
              maxLength={100}
              value={item.label}
              onChange={(e) => update(item.id, { label: e.target.value })}
            />
          </label>
          <label className="cms-label">
            Choose destination
            <Dropdown
              className="cms-select"
              aria-label="Choose destination"
              value={
                preset.some((p) => p.url === item.url) ? item.url : "custom"
              }
              onValueChange={(value) => {
                const match = preset.find((p) => p.url === value);
                update(
                  item.id,
                  match ? { url: match.url, label: match.label } : { url: "" }
                );
              }}
              options={destinations}
            />
          </label>
          <label className="cms-label">
            Link address
            <input
              className="cms-input"
              value={item.url}
              placeholder="https://example.com"
              maxLength={2048}
              onChange={(e) => update(item.id, { url: e.target.value })}
            />
          </label>
          <label className="cms-label">
            Menu icon
            <input
              className="cms-input"
              value={item.icon || ""}
              placeholder="fa-house"
              onChange={(event) =>
                update(item.id, { icon: event.target.value || undefined })
              }
              onBlur={(event) =>
                update(item.id, {
                  icon: menuIconName(event.target.value) || undefined,
                })
              }
            />
            <small>Font Awesome Free icon name or classes.</small>
          </label>
          {place === "header" && items.length > 1 && (
            <label className="cms-label">
              Parent item
              <Dropdown
                className="cms-select"
                aria-label="Parent item"
                value={item.parentId || ""}
                onValueChange={(value) => update(item.id, { parentId: value || undefined })}
                options={[
                  { value: "", label: "Top level" },
                  ...items.filter(
                    (parent) =>
                      parent.id !== item.id &&
                      validMenuStructure(
                        storedItems.map((candidate) =>
                          candidate.id === item.id
                            ? { ...candidate, parentId: parent.id }
                            : candidate
                        ),
                        true
                      )
                  ).map((parent) => ({ value: parent.id, label: parent.label })),
                ]}
              />
            </label>
          )}
        </fieldset>
      ))}
      <button
        className="cms-btn"
        type="button"
        disabled={storedItems.length >= 30}
        onClick={add}
      >
        <Plus size={15} />
        Add menu link
      </button>
    </div>
  );
}
