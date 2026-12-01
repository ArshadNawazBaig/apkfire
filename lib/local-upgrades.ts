import "server-only";
import { isDeepStrictEqual } from "node:util";
import type { DatabaseSync } from "node:sqlite";
import type { Site, Workspace } from "./types";
import { normalizeSite } from "./theme-defaults";
import {
  enrichDemoEntry,
  seedWorkspace,
  starterWorkspace,
  withDemoCatalog,
  withReferenceCatalog,
} from "./seed";

const previousCatalog = "appyn-2.0.18-catalog-v1";
const referenceCatalog = "appyn-2.0.18-reference-catalog-v2";
const referenceDetail = "appyn-2.0.18-reference-detail-v3";
const sampleId = "apk-arcade";

function sameRecords<T extends { id: string }>(left: T[], right: T[]) {
  const ordered = (items: T[]) =>
    [...items].sort((a, b) => a.id.localeCompare(b.id));
  return isDeepStrictEqual(ordered(left), ordered(right));
}

function settings(site: Site) {
  const normalized = normalizeSite(site);
  delete normalized.revision;
  return normalized;
}

function pristineStarter(current: Workspace, baseline: Workspace): boolean {
  const site = current.sites.find((s) => s.id === sampleId);
  const expected = baseline.sites.find((s) => s.id === sampleId);
  if (
    !site ||
    !expected ||
    !isDeepStrictEqual(settings(site), settings(expected))
  )
    return false;
  const relevant = (record: { siteId: string }) => record.siteId === sampleId;
  return (
    sameRecords(
      current.entries.filter(relevant).map(enrichDemoEntry),
      baseline.entries.filter(relevant),
    ) &&
    sameRecords(current.media.filter(relevant), baseline.media.filter(relevant))
  );
}

function hasReaderActivity(db: DatabaseSync) {
  return db
    .prepare(
      "SELECT 1 FROM reader_feedback WHERE site_id=? UNION ALL SELECT 1 FROM reader_votes WHERE site_id=? LIMIT 1",
    )
    .get(sampleId, sampleId);
}

function updateReferenceDetail(db: DatabaseSync) {
  const value = db.prepare("SELECT value FROM state WHERE id=1").get()?.value;
  if (!value || hasReaderActivity(db)) return;
  const state: Workspace = JSON.parse(String(value));
  const site = state.sites.find((s) => s.id === sampleId);
  if (!site?.theme.appyn?.referenceCatalog) return;
  const latest = seedWorkspace();
  // Compare the JSON representation previously persisted to SQLite. Optional
  // block properties without a value were omitted at serialization time.
  const baseline: Workspace = JSON.parse(JSON.stringify(latest));
  const oldSite = baseline.sites.find((s) => s.id === sampleId)!;
  oldSite.theme.appyn!.infoFields.push("price");
  const oldEntry = baseline.entries.find((e) => e.id === "appyn-pubg-mobile")!;
  oldEntry.excerpt = "A tactical battle royale for squads and solo players.";
  oldEntry.seo.description = oldEntry.excerpt;
  oldEntry.blocks[0].news =
    "Version 4.7 introduces Arctic Chronicles, Erangel Subzero and new PvE activities. The release also updates snowy gameplay in World of Wonder.";
  if (!pristineStarter(state, baseline)) return;
  site.theme.appyn.infoFields = latest.sites.find(
    (s) => s.id === sampleId,
  )!.theme.appyn!.infoFields;
  site.revision = crypto.randomUUID();
  const update = latest.entries.find((e) => e.id === oldEntry.id)!;
  state.entries = state.entries.map((entry) =>
    entry.siteId === sampleId && entry.id === update.id ? update : entry,
  );
  db.prepare("UPDATE state SET value=? WHERE id=1").run(JSON.stringify(state));
}

export function initializeWorkspace(db: DatabaseSync) {
  db.exec(
    "CREATE TABLE IF NOT EXISTS workspace_migrations (id TEXT PRIMARY KEY)",
  );
  db.exec("BEGIN IMMEDIATE");
  try {
    if (!db.prepare("SELECT 1 FROM pragma_table_info('site_domains') WHERE name='setup_options'").get()) {
      db.exec(`ALTER TABLE site_domains ADD COLUMN setup_options TEXT NOT NULL DEFAULT '{}'
        CHECK (json_valid(setup_options) AND json_type(setup_options)='object')`);
    }
    const marked = db.prepare("SELECT id FROM workspace_migrations WHERE id=?");
    const needsReference = !marked.get(referenceCatalog);
    if (needsReference) {
      const row = db.prepare("SELECT value FROM state WHERE id=1").get();
      if (!row) {
        const state = seedWorkspace();
        state.sites = state.sites.map((site) => ({
          ...site,
          revision: crypto.randomUUID(),
        }));
        db.prepare("INSERT INTO state(id,value) VALUES(1,?)").run(
          JSON.stringify(state),
        );
      } else {
        const state: Workspace = JSON.parse(String(row.value));
        const upgradedPreviously = marked.get(previousCatalog);
        const previous = starterWorkspace();
        const baseline = upgradedPreviously
          ? withDemoCatalog(previous)
          : previous;
        if (!hasReaderActivity(db) && pristineStarter(state, baseline)) {
          const next = withReferenceCatalog(
            upgradedPreviously ? state : withDemoCatalog(state),
          );
          const changed = next.sites.find((site) => site.id === sampleId)!;
          changed.revision = crypto.randomUUID();
          db.prepare("UPDATE state SET value=? WHERE id=1").run(
            JSON.stringify(next),
          );
        }
      }
      // Record the decision even for customized sites so later deletions are permanent.
      const record = db.prepare(
        "INSERT OR IGNORE INTO workspace_migrations(id) VALUES(?)",
      );
      record.run(previousCatalog);
      record.run(referenceCatalog);
    }
    if (!marked.get(referenceDetail)) {
      if (!needsReference) updateReferenceDetail(db);
      db.prepare("INSERT INTO workspace_migrations(id) VALUES(?)").run(
        referenceDetail,
      );
    }
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}
