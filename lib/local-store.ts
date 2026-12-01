import { withCurrentArtwork } from "./theme-compatibility";
import "server-only";
import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { enrichDemoEntry, seedWorkspace } from "./seed";
import { initializeWorkspace } from "./local-upgrades";
import { normalizeSite, normalizeEditedSite } from "./theme-defaults";
import { entryImages, themeImages } from "./media-references";
import { StudioError } from "./server-config";
import { timestampEntry } from "./entry-dates";
import { assignEntryCategory, categoryHistoryChanged, requireDistinctCategories } from "./category-integrity";
import type { MediaAsset, Workspace } from "./types";
import type { Mutation } from "./validation";

let connection: DatabaseSync | undefined;

export function localDatabase() {
  if (!connection) {
    // This runtime data directory must also stay out of Turbopack's proxy trace.
    const dir = join(/* turbopackIgnore: true */ process.cwd(), ".local");
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    const db = new DatabaseSync(join(dir, "workspace.sqlite"));
    db.exec(`PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL;
      CREATE TABLE IF NOT EXISTS state (id INTEGER PRIMARY KEY CHECK(id=1), value TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS images (id TEXT PRIMARY KEY, bytes BLOB NOT NULL);
      CREATE TABLE IF NOT EXISTS local_google_admins (
        email TEXT PRIMARY KEY, google_sub TEXT NOT NULL UNIQUE, name TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS local_admin_sessions (
        token_hash TEXT PRIMARY KEY, email TEXT NOT NULL REFERENCES local_google_admins(email),
        expires_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS local_session_expiry ON local_admin_sessions(expires_at);
      CREATE TABLE IF NOT EXISTS reader_votes (
        site_id TEXT NOT NULL, entry_id TEXT NOT NULL, reader_key TEXT NOT NULL,
        stars INTEGER NOT NULL CHECK(stars BETWEEN 1 AND 5), created_at INTEGER NOT NULL,
        PRIMARY KEY(site_id,entry_id,reader_key)
      );
      CREATE INDEX IF NOT EXISTS vote_site_date ON reader_votes(site_id,created_at);
      CREATE TABLE IF NOT EXISTS reader_vote_activity (site_id TEXT NOT NULL, created_at INTEGER NOT NULL);
      CREATE INDEX IF NOT EXISTS vote_activity_site_date ON reader_vote_activity(site_id,created_at);
      CREATE TABLE IF NOT EXISTS site_domains (
        site_id TEXT PRIMARY KEY, id TEXT NOT NULL UNIQUE,
        hostname TEXT NOT NULL, record_type TEXT NOT NULL CHECK(record_type IN ('A','AAAA','CNAME')),
        record_value TEXT NOT NULL, token TEXT NOT NULL, revision TEXT NOT NULL,
        verified_at TEXT, checked_at TEXT
      );
      CREATE UNIQUE INDEX IF NOT EXISTS connected_domain_hostname ON site_domains(hostname)
        WHERE verified_at IS NOT NULL;
      CREATE TABLE IF NOT EXISTS reader_feedback (
        id TEXT PRIMARY KEY, site_id TEXT NOT NULL, entry_id TEXT NOT NULL, kind TEXT NOT NULL,
        name TEXT NOT NULL, email TEXT NOT NULL, message TEXT NOT NULL, status TEXT NOT NULL,
        fingerprint TEXT NOT NULL, created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS feedback_site_date ON reader_feedback(site_id,created_at);`);
    initializeWorkspace(db);
    connection = db;
  }
  return connection;
}

export function readLocal(): Workspace {
  const row = localDatabase()
    .prepare("SELECT value FROM state WHERE id=1")
    .get();
  if (!row)
    throw new StudioError(500, "The local workspace could not be opened.");
  const state: Workspace = JSON.parse(String(row.value));
  return {
    ...state,
    sites: state.sites.map(normalizeSite),
    entries: state.entries.map(enrichDemoEntry),
    media: state.media.map(withCurrentArtwork),
  };
}

function transaction(update: (state: Workspace, db: DatabaseSync) => void) {
  const db = localDatabase();
  db.exec("BEGIN IMMEDIATE");
  try {
    const state = readLocal();
    update(state, db);
    db.prepare("UPDATE state SET value=? WHERE id=1").run(
      JSON.stringify(state),
    );
    db.exec("COMMIT");
    return state;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

export function assertSite(state: Workspace, id: string) {
  const site = state.sites.find((site) => site.id === id);
  if (!site)
    throw new StudioError(404, "This website could not be found.");
  return site;
}

function requireLocalMedia(state: Workspace, siteId: string, urls: string[]) {
  const available = new Set(
    state.media
      .filter((asset) => asset.siteId === siteId)
      .map((asset) => asset.url),
  );
  if (
    urls.some((url) => url.startsWith("/api/images/") && !available.has(url))
  ) {
    throw new StudioError(
      409,
      "An image is no longer in this website’s media library. Choose a replacement before saving.",
    );
  }
}

export function localMutation(change: Mutation) {
  return transaction((state, db) => {
    if (change.action === "saveSite") {
      const previous = state.sites.find((item) => item.id === change.site.id);
      if (
        change.expectedRevision !== undefined &&
        (!previous || (previous.revision ?? null) !== change.expectedRevision)
      ) {
        throw new StudioError(
          409,
          "This website changed in another tab. Reload the workspace before saving.",
        );
      }
      const site = {
        ...normalizeEditedSite(change.site, previous),
        revision: crypto.randomUUID(),
      };
      if (previous && categoryHistoryChanged(previous, site)) {
        requireDistinctCategories(previous, site, state.entries);
      }
      if (change.seedDemo) {
        if (previous)
          throw new StudioError(409, "Use the demo starter when creating a new website.");
        const sample = seedWorkspace();
        const source = sample.sites.find((item) => item.id === "apk-arcade")!;
        site.theme = source.theme;
        state.entries.push(...sample.entries
          .filter((entry) => entry.siteId === source.id && entry.status === "published")
          .map((entry) => ({ ...entry, siteId: site.id })));
        state.media.push(...sample.media
          .filter((asset) => asset.siteId === source.id)
          .map((asset) => ({ ...asset, siteId: site.id, id: crypto.randomUUID() })));
      }
      requireLocalMedia(state, site.id, themeImages(site));
      if (
        state.sites.some(
          (item) => item.slug === site.slug && item.id !== site.id,
        )
      )
        throw new StudioError(409, "A website already uses that slug.");
      state.sites = [
        site,
        ...state.sites.filter((item) => item.id !== site.id),
      ];
      return;
    }
    const site = assertSite(state, change.siteId);
    if (change.action === "deleteSite") {
      if ((site.revision ?? null) !== change.expectedRevision) {
        throw new StudioError(
          409,
          "This website changed in another tab. Reload the workspace before deleting it.",
        );
      }
      const deleteImage = db.prepare("DELETE FROM images WHERE id=?");
      for (const asset of state.media) {
        if (asset.siteId === site.id) deleteImage.run(asset.id);
      }
      db.prepare("DELETE FROM reader_votes WHERE site_id=?").run(site.id);
      db.prepare("DELETE FROM reader_vote_activity WHERE site_id=?").run(site.id);
      db.prepare("DELETE FROM reader_feedback WHERE site_id=?").run(site.id);
      db.prepare("DELETE FROM site_domains WHERE site_id=?").run(site.id);
      state.media = state.media.filter((asset) => asset.siteId !== site.id);
      state.entries = state.entries.filter((entry) => entry.siteId !== site.id);
      state.sites = state.sites.filter((item) => item.id !== site.id);
      return;
    }
    if (change.action === "saveEntry") {
      const { entry } = change;
      if (entry.siteId !== change.siteId)
        throw new StudioError(
          400,
          "This entry belongs to a different website.",
        );
      const previous = state.entries.find(
        (item) => item.siteId === entry.siteId && item.id === entry.id,
      );
      if (
        change.expectedUpdatedAt !== undefined &&
        (previous?.updatedAt ?? null) !== change.expectedUpdatedAt
      ) {
        throw new StudioError(
          409,
          "This entry changed in another tab. Reload it before saving.",
        );
      }
      if (
        state.entries.some(
          (item) =>
            item.siteId === entry.siteId &&
            item.slug === entry.slug &&
            item.id !== entry.id,
        )
      ) {
        throw new StudioError(
          409,
          "Another entry on this website already uses that slug.",
        );
      }
      requireLocalMedia(state, entry.siteId, entryImages(entry));
      const assigned = assignEntryCategory(entry, previous, site.theme.appfire?.categoryChanges);
      const saved = timestampEntry(assigned, previous);
      state.entries = [
        saved,
        ...state.entries.filter(
          (item) => !(item.id === entry.id && item.siteId === entry.siteId),
        ),
      ];
      return;
    }
    if (change.action === "deleteEntry") {
      const previous = state.entries.find(entry => entry.siteId === change.siteId && entry.id === change.id);
      if (previous && change.expectedUpdatedAt !== undefined && previous.updatedAt !== change.expectedUpdatedAt)
        throw new StudioError(409, "This entry changed. Reload it before deleting it.");
      db.prepare("DELETE FROM reader_votes WHERE site_id=? AND entry_id=?").run(change.siteId, change.id);
      db.prepare(
        "DELETE FROM reader_feedback WHERE site_id=? AND entry_id=?",
      ).run(change.siteId, change.id);
      state.entries = state.entries.filter(
        (item) => !(item.id === change.id && item.siteId === change.siteId),
      );
      return;
    }
    const media = state.media.find(
      (item) => item.id === change.id && item.siteId === change.siteId,
    );
    if (!media) throw new StudioError(404, "This image could not be found.");
    if (change.action === "updateMedia") {
      media.alt = change.alt;
      return;
    }
    if (
      state.entries.some(
        (item) =>
          item.siteId === change.siteId &&
          entryImages(item).includes(media.url),
      ) ||
      state.sites.some(
        (site) =>
          site.id === change.siteId && themeImages(site).includes(media.url),
      )
    ) {
      throw new StudioError(
        409,
        "Remove this image from the website theme or its content before deleting it.",
      );
    }
    state.media = state.media.filter((item) => item !== media);
    db.prepare("DELETE FROM images WHERE id=?").run(media.id);
  });
}

export function addLocalMedia(asset: MediaAsset, bytes: Buffer) {
  return transaction((state, db) => {
    assertSite(state, asset.siteId);
    db.prepare("INSERT INTO images(id,bytes) VALUES (?,?)").run(
      asset.id,
      bytes,
    );
    state.media.unshift(asset);
  });
}

export function localImage(id: string) {
  return localDatabase().prepare("SELECT bytes FROM images WHERE id=?").get(id)
    ?.bytes as Uint8Array | undefined;
}
