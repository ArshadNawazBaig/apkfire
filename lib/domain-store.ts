import "server-only";
import { randomBytes, randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import type { DatabaseSync } from "node:sqlite";
import { sameAddressSet } from "./domain-types";
import type {
  DomainBinding,
  DomainRecordType,
  DomainSettings,
} from "./domain-types";
import { normalizeAdditionalRecords, normalizeDomainRedirect } from "./domain-config";
import { localDatabase } from "./local-store";
import { neonConfigured, StudioError } from "./server-config";
import { databaseError, neonPool, publicReaderSchema, withTransaction } from "./neon";
import { verifySite, type WorkspaceSession } from "./workspace";

const columns =
  "id,site_id,hostname,record_type,record_value,token,revision,verified_at,checked_at,setup_options";
type SetupOptions = Pick<DomainSettings, "additionalRecords" | "redirect">;
type Row = {
  id: string;
  site_id: string;
  hostname: string;
  record_type: DomainRecordType;
  record_value: string;
  token: string;
  revision: string;
  verified_at: string | Date | null;
  checked_at: string | Date | null;
  setup_options: SetupOptions | string;
};
type PublishedDomain = { siteId: string; slug: string; hostname: string };

function binding(row: Row): DomainBinding {
  const options: SetupOptions = typeof row.setup_options === "string"
    ? JSON.parse(row.setup_options)
    : row.setup_options;
  return {
    id: row.id,
    siteId: row.site_id,
    hostname: row.hostname,
    recordType: row.record_type,
    recordValue: row.record_value,
    additionalRecords: options.additionalRecords ?? [],
    redirect: options.redirect ?? null,
    token: row.token,
    revision: row.revision,
    verifiedAt: row.verified_at && new Date(row.verified_at).toISOString(),
    checkedAt: row.checked_at && new Date(row.checked_at).toISOString(),
  };
}

function stale() {
  return new StudioError(
    409,
    "The domain settings changed. Refresh the settings and try again.",
  );
}
function hostnameTaken() {
  return new StudioError(
    409,
    "This domain is already connected to another website.",
  );
}
function domainError(error: unknown) {
  const code = (error as { code?: string } | null)?.code;
  if (code === "23505") return hostnameTaken();
  if (code === "23514")
    return new StudioError(400, "Check the hostname and DNS record settings.");
  return databaseError(error);
}

function readLocalBinding(db: DatabaseSync, siteId: string) {
  const row = db
    .prepare(`SELECT ${columns} FROM site_domains WHERE site_id=?`)
    .get(siteId);
  return row ? binding(row as unknown as Row) : null;
}

// Keep the website existence check, revision comparison, and write under one
// SQLite lock, including races with deletion and re-creation of the website.
function localChange<T>(
  siteId: string,
  expectedRevision: string | null,
  change: (db: DatabaseSync, previous: DomainBinding | null) => T,
): T {
  const db = localDatabase();
  db.exec("BEGIN IMMEDIATE");
  try {
    const found = db
      .prepare(
        `
      SELECT 1 FROM state, json_each(state.value,'$.sites') AS site
      WHERE state.id=1 AND json_extract(site.value,'$.id')=?`,
      )
      .get(siteId);
    if (!found) throw new StudioError(404, "This website could not be found.");
    const previous = readLocalBinding(db, siteId);
    if ((previous?.revision ?? null) !== expectedRevision) throw stale();
    const result = change(db, previous);
    db.exec("COMMIT");
    return result;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

export async function getSiteDomain(session: WorkspaceSession, siteId: string) {
  await verifySite(session, siteId);
  if (!session) return readLocalBinding(localDatabase(), siteId);
  const { rows } = await neonPool()
    .query<Row>(
      `SELECT ${columns} FROM studio_domains WHERE owner_id=$1 AND site_id=$2`,
      [session.user.id, siteId],
    )
    .catch((error) => {
      throw domainError(error);
    });
  return rows[0] ? binding(rows[0]) : null;
}

function updatedBinding(
  siteId: string,
  settings: DomainSettings,
  previous: DomainBinding | null,
): DomainBinding {
  const sameHost = previous?.hostname === settings.hostname;
  const additionalRecords = normalizeAdditionalRecords(
    settings,
    settings.additionalRecords ?? (sameHost ? previous?.additionalRecords : undefined),
  ) ?? [];
  const redirect = normalizeDomainRedirect(
    settings,
    settings.redirect === undefined && sameHost ? previous?.redirect : settings.redirect,
  ) ?? null;
  const previousRecords = previous?.additionalRecords ?? [];
  const samePrimary = sameHost && previous?.recordType === settings.recordType &&
    previous.recordValue === settings.recordValue;
  if (
    previous && samePrimary &&
    isDeepStrictEqual(previousRecords, additionalRecords) &&
    isDeepStrictEqual(previous.redirect ?? null, redirect)
  )
    return previous;
  const sameTraffic = samePrimary && sameAddressSet(additionalRecords, previousRecords);
  return {
    ...settings,
    additionalRecords,
    redirect,
    siteId,
    id: sameHost && previous ? previous.id : randomUUID(),
    token:
      sameHost && previous ? previous.token : randomBytes(24).toString("hex"),
    revision: randomUUID(),
    checkedAt: sameTraffic ? previous.checkedAt : null,
    verifiedAt: sameTraffic ? previous.verifiedAt : null,
  };
}

function serializeOptions({ additionalRecords, redirect }: DomainSettings) {
  return JSON.stringify({
    additionalRecords: additionalRecords?.length ? additionalRecords : undefined,
    redirect: redirect ?? undefined,
  });
}

export async function saveSiteDomain(
  session: WorkspaceSession,
  siteId: string,
  settings: DomainSettings,
  expectedRevision: string | null,
): Promise<DomainBinding> {
  if (!session) {
    return localChange(siteId, expectedRevision, (db, previous) => {
      const next = updatedBinding(siteId, settings, previous);
      if (previous === next) return previous;
      db.prepare(
        `INSERT INTO site_domains
        (site_id,id,hostname,record_type,record_value,token,revision,verified_at,checked_at,setup_options)
        VALUES (?,?,?,?,?,?,?,?,?,?)
        ON CONFLICT(site_id) DO UPDATE SET id=excluded.id,hostname=excluded.hostname,
        record_type=excluded.record_type,record_value=excluded.record_value,token=excluded.token,
        revision=excluded.revision,verified_at=excluded.verified_at,checked_at=excluded.checked_at,
        setup_options=excluded.setup_options`,
      ).run(
        siteId,
        next.id,
        next.hostname,
        next.recordType,
        next.recordValue,
        next.token,
        next.revision,
        next.verifiedAt,
        next.checkedAt,
        serializeOptions(next),
      );
      return next;
    });
  }
  const ownerId = session.user.id;
  return withTransaction(async (client) => {
    const site = await client.query(
      "SELECT 1 FROM studio_sites WHERE owner_id=$1 AND id=$2 FOR UPDATE",
      [ownerId, siteId],
    );
    if (!site.rowCount)
      throw new StudioError(404, "This website could not be found.");
    const { rows } = await client.query<Row>(
      `SELECT ${columns} FROM studio_domains WHERE owner_id=$1 AND site_id=$2 FOR UPDATE`,
      [ownerId, siteId],
    );
    const previous = rows[0] ? binding(rows[0]) : null;
    if ((previous?.revision ?? null) !== expectedRevision) throw stale();
    const next = updatedBinding(siteId, settings, previous);
    if (next === previous) return previous;
    await client.query(
      `INSERT INTO studio_domains (owner_id,site_id,id,hostname,record_type,record_value,token,revision,verified_at,checked_at,setup_options)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::jsonb)
       ON CONFLICT (site_id) DO UPDATE SET id=excluded.id,hostname=excluded.hostname,
       record_type=excluded.record_type,record_value=excluded.record_value,token=excluded.token,
       revision=excluded.revision,verified_at=excluded.verified_at,checked_at=excluded.checked_at,
       setup_options=excluded.setup_options WHERE studio_domains.owner_id=excluded.owner_id`,
      [
        ownerId,
        siteId,
        next.id,
        next.hostname,
        next.recordType,
        next.recordValue,
        next.token,
        next.revision,
        next.verifiedAt,
        next.checkedAt,
        serializeOptions(next),
      ],
    );
    return next;
  }).catch((error) => {
    throw domainError(error);
  });
}

export async function removeSiteDomain(
  session: WorkspaceSession,
  siteId: string,
  expectedRevision: string,
) {
  if (!session)
    return localChange(siteId, expectedRevision, (db) => {
      db.prepare("DELETE FROM site_domains WHERE site_id=?").run(siteId);
    });
  await verifySite(session, siteId);
  const result = await neonPool()
    .query(
      "DELETE FROM studio_domains WHERE owner_id=$1 AND site_id=$2 AND revision=$3",
      [session.user.id, siteId, expectedRevision],
    )
    .catch((error) => {
      throw domainError(error);
    });
  if (!result.rowCount) throw stale();
}

export async function finishDomainCheck(
  session: WorkspaceSession,
  siteId: string,
  expected: DomainBinding,
  verified: boolean,
): Promise<DomainBinding> {
  if (!session)
    return localChange(siteId, expected.revision, (db, previous) => {
      if (!previous || previous.id !== expected.id) throw stale();
      if (verified) {
        if (!previous.recordValue)
          throw new StudioError(
            400,
            "Enter the DNS target before verification.",
          );
        const taken = db
          .prepare(
            `SELECT 1 FROM site_domains WHERE hostname=?
        AND verified_at IS NOT NULL AND site_id<>?`,
          )
          .get(previous.hostname, siteId);
        if (taken) throw hostnameTaken();
      }
      const checkedAt = new Date().toISOString();
      const next = {
        ...previous,
        checkedAt,
        verifiedAt: verified ? (previous.verifiedAt ?? checkedAt) : null,
        revision: randomUUID(),
      };
      db.prepare(
        "UPDATE site_domains SET checked_at=?,verified_at=?,revision=? WHERE site_id=?",
      ).run(checkedAt, next.verifiedAt, next.revision, siteId);
      return next;
    });
  const { rows } = await neonPool()
    .query<Row>(
      `UPDATE studio_domains SET checked_at=now(),
     verified_at=CASE WHEN $5 THEN coalesce(verified_at,now()) ELSE NULL END, revision=gen_random_uuid()
     WHERE owner_id=$1 AND site_id=$2 AND id=$3 AND revision=$4 RETURNING ${columns}`,
      [session.user.id, siteId, expected.id, expected.revision, verified],
    )
    .catch((error) => {
      throw domainError(error);
    });
  if (!rows[0]) throw stale();
  return binding(rows[0]);
}

async function publishedDomain(
  hostname: string | null,
  siteId: string | null,
): Promise<PublishedDomain | null> {
  if (!neonConfigured()) {
    const row = localDatabase()
      .prepare(
        `SELECT d.site_id AS siteId,
      d.hostname,json_extract(site.value,'$.slug') AS slug FROM site_domains d
      JOIN state ON state.id=1 JOIN json_each(state.value,'$.sites') AS site
      ON json_extract(site.value,'$.id')=d.site_id
      WHERE d.verified_at IS NOT NULL AND ${hostname === null ? "d.site_id=?" : "d.hostname=?"}`,
      )
      .get(hostname ?? siteId);
    return (row as unknown as PublishedDomain | undefined) ?? null;
  }
  const { rows } = await neonPool()
    .query<PublishedDomain>(
      `SELECT d.site_id AS "siteId",d.hostname,s.slug FROM ${publicReaderSchema}.studio_domains d JOIN ${publicReaderSchema}.studio_sites s ON s.id=d.site_id
     WHERE d.verified_at IS NOT NULL AND ${hostname === null ? "d.site_id=$1" : "d.hostname=$1"}`,
      [hostname ?? siteId],
    )
    .catch((error) => {
      throw domainError(error);
    });
  return rows[0] ?? null;
}

export function lookupVerifiedDomain(hostname: string) {
  return publishedDomain(hostname, null);
}

export async function lookupVerifiedSiteDomain(siteId: string) {
  return (await publishedDomain(null, siteId))?.hostname ?? null;
}
