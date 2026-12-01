"use client";
import type { WorkspaceChange } from "@/lib/workspace-changes";
import { useRef, useState, useEffect, useMemo } from "react";
import { saveEntry } from "@/lib/client";
import type { Entry, MediaAsset, Site } from "@/lib/types";
import type { PublishingOptions } from "@/lib/publishing-options";
import { useUnsavedChanges } from "@/components/content/useUnsavedChanges";
import { Dropdown } from "@/components/ui/Dropdown";
import { Setting, TextInput } from "../PanelFields";
import { parseCatalog, planCatalog, type CatalogRow } from "./catalog";

interface Props {
  site: Site;
  entries: Entry[];
  media: MediaAsset[];
  settings: PublishingOptions;
  mod: boolean;
  onWorkspaceChange: (change: WorkspaceChange) => void;
  updateOnly?: boolean;
}
export function CatalogTransfer({
  site,
  entries,
  media,
  settings,
  mod,
  onWorkspaceChange,
  updateOnly,
}: Props) {
  const [exportPage, setExportPage] = useState(0);
  const [{ url: store, entryId }, setListing] = useState<{ url: string; entryId?: string }>({ url: "" });
  const [rows, setRows] = useState<CatalogRow[]>([]),
    [problem, setProblem] = useState(""),
    [status, setStatus] = useState(""),
    [busy, setBusy] = useState(false);
  const working = useRef(false),
    file = useRef<HTMLInputElement>(null);
  const pending = rows.filter(
    (row) => row.action !== "Skip" && !row.result?.startsWith("Saved")
  );
  useUnsavedChanges(busy, working);
  useEffect(() => {
    const block = (event: Event) => {
      if (working.current) event.preventDefault();
    };
    window.addEventListener("appfire:before-group", block);
    return () => window.removeEventListener("appfire:before-group", block);
  }, []);
  function stage(input: unknown[]) {
    const importSettings = updateOnly
      ? {
          ...settings,
          imports: { ...settings.imports, duplicates: "update" as const },
        }
      : settings;
    const staged = planCatalog(
      input,
      site,
      entries,
      media,
      importSettings,
      mod
    );
    setRows(
      updateOnly
        ? staged.map((row) => ({
            ...row,
            action: row.expected ? row.action : "Skip",
          }))
        : staged
    );
    setStatus(
      "Review the entries before writing to this site. Stage the file again after changing import settings."
    );
  }
  async function perform(work: () => Promise<void>) {
    if (working.current) return;
    working.current = true;
    setBusy(true);
    setProblem("");
    setStatus("");
    try {
      await work();
    } catch (e) {
      setProblem((e as Error).message);
    } finally {
      working.current = false;
      setBusy(false);
    }
  }
  async function openFile(selected: File) {
    await perform(async () => {
      if (selected.size > 4_000_000)
        throw new Error("Choose a file under 4 MB.");
      stage(parseCatalog(await selected.text(), site));
    });
  }
  async function fetchStore() {
    await perform(async () => {
      let packageId = store.trim();
      if (packageId.startsWith("https://")) {
        const u = new URL(packageId);
        if (
          u.origin !== "https://play.google.com" ||
          u.pathname !== "/store/apps/details"
        )
          throw new Error(
            "Enter a Google Play listing URL or Android package ID."
          );
        packageId = u.searchParams.get("id") ?? "";
      }
      const response = await fetch("/api/catalog/google-play", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          packageId,
          siteId: site.id,
          language: (mod ? settings.mods : settings.imports).language,
        }),
      });
      const result = await response.json();
      if (!response.ok)
        throw new Error(result.error ?? "The listing could not be read.");
      stage([result]);
    });
  }
  async function apply() {
    await perform(async () => {
      const revised = [...rows];
      for (const row of pending) {
        const index = revised.indexOf(row);
        try {
          onWorkspaceChange(await saveEntry(site.id, row.entry, row.expected));
          revised[index] = { ...row, result: "Saved" };
        } catch (e) {
          revised[index] = { ...row, result: (e as Error).message };
        }
        setRows([...revised]);
      }
      setStatus(
        revised.filter((r) => r.result === "Saved").length +
          " entries saved. Review any remaining errors before retrying."
      );
    });
  }
  const batches = useMemo(() => {
    const exportEntries = mod
      ? entries.filter((e) => e.blocks.some((b) => b.type === "game" && b.mod))
      : entries;
    const batches: Entry[][] = [];
    let bytes = 0;
    for (const entry of exportEntries) {
      const size = new Blob([JSON.stringify(entry)]).size + 1;
      if (
        !batches.length ||
        batches.at(-1)!.length >= 100 ||
        bytes + size > 3_800_000
      ) {
        batches.push([]);
        bytes = 0;
      }
      batches.at(-1)!.push(entry);
      bytes += size;
    }
    return batches;
  }, [entries, mod]);
  const chosenPage = Math.min(exportPage, Math.max(0, batches.length - 1));
  const linkedApps = updateOnly ? entries.flatMap((entry) => {
    const game = entry.blocks.find((block) =>
      block.type === "game" &&
      (settings.includeModsInUpdates || !block.mod) &&
      block.storeUrl?.startsWith("https://play.google.com/store/apps/details?")
    );
    return game?.type === "game" && game.storeUrl
      ? [{ value: entry.id, label: entry.title, url: game.storeUrl }]
      : [];
  }) : [];
  function exportCatalog() {
    const output = batches[chosenPage] ?? [];
    const blob = new Blob(
      [
        JSON.stringify({
          format: "arcadepress.catalog.v1",
          site: site.slug,
          entries: output,
        }),
      ],
      { type: "application/json" }
    );
    const href = URL.createObjectURL(blob),
      a = document.createElement("a");
    a.href = href;
    a.download =
      site.slug +
      (mod ? "-mods" : "-catalog") +
      (batches.length > 1 ? "-" + (chosenPage + 1) : "") +
      ".json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(href), 1000);
  }
  return (
    <>
      <Setting
        label={updateOnly ? "Update an app" : "Import from Google Play"}
        help="Read public listing text, developer and rating from Google Play. No application file is downloaded."
      >
        {updateOnly && (
          <Dropdown
            className="cms-select"
            aria-label="Choose an app to check"
            value={entryId ?? linkedApps.find((app) => app.url === store)?.value ?? ""}
            options={[{ value: "", label: "Choose a linked app" }, ...linkedApps]}
            onValueChange={(value) => {
              const app = linkedApps.find((option) => option.value === value);
              setListing({ entryId: value, url: app?.url ?? "" });
            }}
          />
        )}
        <TextInput
          label="Google Play URL or package ID"
          value={store}
          placeholder="Google Play URL or package ID"
          onChange={(url) => setListing({ url })}
        />
        <button
          disabled={busy || !store.trim()}
          className="btn secondary"
          type="button"
          onClick={fetchStore}
        >
          {busy ? "Working…" : "Read Google Play listing"}
        </button>
      </Setting>
      <Setting
        label="Import catalog"
        help="Choose a WordPress WXR export or a local JSON catalog. Up to 100 entries and 4 MB per import."
      >
        <input
          type="file"
          ref={file}
          accept=".json,.xml,application/json,text/xml,application/xml"
          aria-label="Catalog file"
          disabled={busy}
          onChange={(e) => {
            const selected = e.target.files?.[0];
            if (selected) void openFile(selected);
            e.target.value = "";
          }}
        />
      </Setting>
      {(problem || status) && (
        <div className="wp-notice" role={problem ? "alert" : "status"}>
          {problem || status}
        </div>
      )}
      {rows.length > 0 && (
        <Setting label="Import preview">
          <div className="wp-transfer-table">
            <table>
              <thead>
                <tr>
                  <th>Entry</th>
                  <th>Action</th>
                  <th>Result</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={i}>
                    <td>{r.entry.title}</td>
                    <td>{r.action}</td>
                    <td>{r.result || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <button
            className="btn primary"
            type="button"
            disabled={busy || !pending.length}
            onClick={apply}
          >
            Apply {pending.length} {pending.length === 1 ? "entry" : "entries"}
          </button>
        </Setting>
      )}
      <Setting
        label="Export catalog"
        help="JSON includes content, metadata and image addresses. Media binaries stay in their existing library."
      >
        {batches.length > 1 && (
          <Dropdown
            aria-label="Export batch"
            className="cms-select"
            value={String(chosenPage)}
            onValueChange={(value) => setExportPage(Number(value))}
            options={batches.map((batch, index) => ({
              value: String(index),
              label: `Part ${index + 1} of ${batches.length} · ${batch.length} entries`,
            }))}
          />
        )}
        <button className="btn secondary" type="button" onClick={exportCatalog}>
          Download {mod ? "MOD " : ""}catalog JSON
        </button>
      </Setting>
    </>
  );
}
