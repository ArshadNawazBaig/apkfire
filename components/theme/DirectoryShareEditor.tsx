"use client";

import { useState } from "react";
import { Dropdown } from "@/components/ui/Dropdown";
import { resolveCategory, sameCategory, siteCategoryNames } from "@/lib/categories";
import { referenceOrder } from "@/lib/appfire-reference-order";
import { entryKind } from "@/lib/theme-defaults";
import type { DirectoryShare, Entry, Site } from "@/lib/types";
import { Choice, Setting, TextInput } from "./PanelFields";

const directoryLabels = {
  blog: "Blog", games: "Games", category: "Category", developer: "Developer",
  tag: "Tag", search: "Search results",
} satisfies Record<DirectoryShare["kind"], string>;

export function DirectoryShareEditor({ site, entries, onChange }: {
  site: Site;
  entries: Entry[];
  onChange: (shares: DirectoryShare[]) => void;
}) {
  const [kind, setKind] = useState<DirectoryShare["kind"]>("blog");
  const [topic, setTopic] = useState("");
  const shares = site.theme.directoryShares ?? [];
  const hasTopics = kind === "category" || kind === "developer" || kind === "tag";
  const topics = new Set<string>();
  if (kind === "category") {
    for (const name of siteCategoryNames(site, entries)) topics.add(name);
  } else if (kind === "developer" || kind === "tag") {
    for (const entry of entries) {
      if (entry.siteId !== site.id || entry.type !== "post") continue;
      if (kind === "tag") {
        for (const tag of entry.tags ?? []) topics.add(tag);
      } else if (entryKind(entry) === "app") {
        const name = entry.blocks.find((block) => block.type === "game")?.publisher;
        if (name?.trim()) topics.add(name.trim());
      }
    }
    if (kind === "tag" && site.theme.appfire?.referenceCatalog) {
      for (const tag of referenceOrder.sidebarTags) topics.add(tag);
    }
  }
  function currentTopic(name: string) {
    return kind === "category" ? resolveCategory(site.theme.appfire, name) ?? name : name;
  }
  for (const share of shares) {
    if (share.kind === kind && share.topic) topics.add(currentTopic(share.topic));
  }
  const selectedTopic = topic ? currentTopic(topic) : "";
  const matches = (share: DirectoryShare) => {
    if (share.kind !== kind) return false;
    if (!share.topic || !selectedTopic) return !share.topic && !selectedTopic;
    return kind === "category"
      ? sameCategory(currentTopic(share.topic), selectedTopic)
      : share.topic === selectedTopic;
  };
  const rule = shares.find(matches);
  function update(patch: Partial<Pick<DirectoryShare, "title" | "description">>) {
    const revised: DirectoryShare = {
      kind,
      ...(selectedTopic ? { topic: selectedTopic } : {}),
      title: rule?.title ?? "",
      description: rule?.description ?? "",
      ...patch,
    };
    const remaining = shares.filter((share) => !matches(share));
    if (revised.title || revised.description) remaining.push(revised);
    onChange(remaining);
  }
  return (
    <Setting label="Directory link previews" help="Use {topic} for the directory name or search term and {site} for the website name. Leave a field blank to use its default.">
      <label className="cms-label">
        Directory
        <Choice label="Directory" value={kind} labels={directoryLabels}
          onChange={(value) => { setKind(value); setTopic(""); }} />
      </label>
      {hasTopics && (
        <label className="cms-label">
          Apply to
          <Dropdown aria-label="Apply to" className="cms-select" value={selectedTopic} onValueChange={setTopic}
            options={[
              { value: "", label: "All " + ({ category: "categories", developer: "developers", tag: "tags" })[kind] },
              ...Array.from(topics).sort((a, b) => a.localeCompare(b)).map((value) => ({ value, label: value })),
            ]}
          />
        </label>
      )}
      <label className="cms-label">
        Share title
        <TextInput label="Directory share title" maxLength={250} value={rule?.title ?? ""}
          onChange={(title) => update({ title })} />
      </label>
      <label className="cms-label">
        Share description
        <TextInput label="Directory share description" maxLength={700} multiline value={rule?.description ?? ""}
          onChange={(description) => update({ description })} />
      </label>
    </Setting>
  );
}
