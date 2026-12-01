import { createHash } from "node:crypto";

export class ImportError extends Error {}

const scope = (row) => row.siteId ?? row.site_id;
const bySite = (rows, id) => rows.filter((row) => scope(row) === id);
const digest = (value) => createHash("sha256").update(value).digest("hex");

function sortedRows(rows) {
  return rows.map((row) => JSON.stringify(row)).sort();
}

function siteFingerprint(db, state, site) {
  const media = bySite(state.media, site.id);
  const imageBytes = db.prepare("SELECT bytes FROM images WHERE id=?");
  const hashes = media.filter((asset) => asset.url.startsWith("/api/images/")).map((asset) =>
    [asset.id, digest(Buffer.from(imageBytes.get(asset.id).bytes))],
  ).sort(([a], [b]) => a.localeCompare(b));
  return digest(JSON.stringify([
    site, sortedRows(bySite(state.entries, site.id)), sortedRows(media), hashes,
    sortedRows(bySite(state.domains, site.id)), sortedRows(bySite(state.feedback, site.id)),
    sortedRows(bySite(state.votes, site.id)),
  ]));
}

function assertUnique(items, read, label) {
  const seen = new Set();
  for (const item of items) {
    const key = read(item);
    if (seen.has(key)) throw new ImportError(`Duplicate ${label} in SQLite: ${key}`);
    seen.add(key);
  }
  return seen;
}

function allocateName(name, occupied, reserved, maxLength) {
  if (!occupied.has(name)) {
    occupied.add(name);
    return name;
  }
  for (let n = 1; ; n++) {
    const suffix = n === 1 ? "-local" : `-local-${n}`;
    const candidate = name.slice(0, maxLength - suffix.length).replace(/-+$/, "") + suffix;
    if (!occupied.has(candidate) && !reserved.has(candidate)) {
      occupied.add(candidate);
      return candidate;
    }
  }
}

function feedbackId(ownerId, id, occupied) {
  for (let n = 1; ; n++) {
    const hash = digest(JSON.stringify([ownerId, id, n]));
    const candidate = `${hash.slice(0, 8)}-${hash.slice(8, 12)}-8${hash.slice(13, 16)}-a${hash.slice(17, 20)}-${hash.slice(20, 32)}`;
    if (!occupied.has(candidate)) return candidate;
  }
}

// Map URL fields only. Reader routes use slugs; widget selections use scoped entry IDs.
function remapLinks(value, slugs, field = "") {
  if (Array.isArray(value)) return value.map((item) => remapLinks(item, slugs, field));
  if (value && typeof value === "object")
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, remapLinks(item, slugs, key)]));
  if (typeof value !== "string" || !/^(url|href|canonical|link)$/i.test(field)) return value;
  return value.replace(/^\/(sites|gate|l)\/([^/?#]+)(?=[/?#]|$)/, (path, route, slug) =>
    slugs.has(slug) ? `/${route}/${slugs.get(slug)}` : path);
}

export async function planMerge(client, db, state, ownerId) {
  const reservedIds = assertUnique(state.sites, (s) => s.id, "website ID");
  const reservedSlugs = assertUnique(state.sites, (s) => s.slug, "website slug");
  for (const s of state.sites) {
    if (!/^[a-zA-Z0-9_-]{1,100}$/.test(s.id) || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(s.slug) || s.slug.length > 140)
      throw new ImportError("A source website has an invalid ID or slug.");
  }
  const entryIds = assertUnique(state.entries, (e) => JSON.stringify([e.siteId, e.id]), "site/entry ID");
  assertUnique(state.entries, (e) => JSON.stringify([e.siteId, e.slug]), "site/entry slug");
  assertUnique(state.media, (e) => JSON.stringify([e.siteId, e.id]), "site/media ID");
  assertUnique(state.feedback, (e) => e.id.toLowerCase(), "feedback ID");
  for (const item of [...state.votes, ...state.feedback])
    if (!entryIds.has(JSON.stringify([item.site_id, item.entry_id]))) throw new ImportError("Feedback or a vote refers to a missing entry.");
  for (const item of state.domains)
    if (!reservedIds.has(item.site_id)) throw new ImportError("A domain refers to a missing website.");

  const { rows: existing } = await client.query("SELECT id,slug FROM public.studio_sites");
  const ids = new Set(existing.map((s) => s.id));
  const slugs = new Set(existing.map((s) => s.slug));
  const hasReceipts = (await client.query("SELECT to_regclass('private.studio_local_imports') AS rel")).rows[0].rel;
  const receipts = hasReceipts ? (await client.query(
    "SELECT source_id, fingerprint, target_id, target_slug FROM private.studio_local_imports WHERE owner_id=$1", [ownerId],
  )).rows : [];
  const previous = new Map(receipts.map((r) => [r.source_id, r]));
  const plan = state.sites.map((site) => {
    const fingerprint = siteFingerprint(db, state, site);
    const receipt = previous.get(site.id);
    if (receipt && fingerprint !== receipt.fingerprint)
      throw new ImportError(`Website ${site.id} changed since its successful import. Reconcile it separately before merging this snapshot.`);
    return {
      sourceId: site.id, sourceSlug: site.slug, fingerprint, skipped: !!receipt,
      targetId: receipt?.target_id ?? allocateName(site.id, ids, reservedIds, 100),
      targetSlug: receipt?.target_slug ?? allocateName(site.slug, slugs, reservedSlugs, 140),
    };
  });

  const newIds = new Map(plan.filter((p) => !p.skipped).map((p) => [p.sourceId, p.targetId]));
  const newSlugs = new Map(plan.map((p) => [p.sourceSlug, p.targetSlug]));
  const siteScoped = (rows) => rows.filter((row) => newIds.has(row.siteId)).map((row) =>
    ({ ...remapLinks(row, newSlugs), siteId: newIds.get(row.siteId) }));
  const dbScoped = (rows) => rows.filter((row) => newIds.has(row.site_id)).map((row) =>
    ({ ...row, site_id: newIds.get(row.site_id) }));
  const feedback = dbScoped(state.feedback);
  const sourceFeedbackIds = feedback.map((f) => f.id.toLowerCase());
  // Look up only potential conflicts. Candidates generated to resolve them are checked too.
  const { rows: conflicts } = await client.query(
    "SELECT id FROM public.studio_feedback WHERE id=ANY($1::uuid[])", [sourceFeedbackIds],
  );
  const taken = new Set(conflicts.map((r) => r.id));
  const reserved = new Set([...sourceFeedbackIds, ...taken]);
  for (const item of feedback) {
    if (!taken.has(item.id.toLowerCase())) continue;
    let id;
    do {
      id = feedbackId(ownerId, item.id, reserved);
      reserved.add(id);
    } while ((await client.query("SELECT 1 FROM public.studio_feedback WHERE id=$1", [id])).rowCount);
    item.id = id;
  }
  return {
    plan,
    state: {
      ...state,
      sites: state.sites.filter((s) => newIds.has(s.id)).map((s) => ({
        ...remapLinks(s, newSlugs), id: newIds.get(s.id), slug: newSlugs.get(s.slug),
      })),
      entries: siteScoped(state.entries), media: siteScoped(state.media),
      urls: new Map([...state.urls].filter(([id]) => newIds.has(id)).map(([id, urls]) => [newIds.get(id), urls])),
      domains: dbScoped(state.domains), votes: dbScoped(state.votes), feedback,
    },
  };
}

export async function saveReceipts(client, ownerId, plan) {
  await client.query(`CREATE TABLE IF NOT EXISTS private.studio_local_imports (
    owner_id uuid NOT NULL REFERENCES private.studio_admins(id), source_id text NOT NULL,
    fingerprint text NOT NULL, target_id text NOT NULL, target_slug text NOT NULL,
    PRIMARY KEY(owner_id,source_id))`);
  for (const site of plan.filter((p) => !p.skipped)) {
    await client.query(
      "INSERT INTO private.studio_local_imports(owner_id,source_id,fingerprint,target_id,target_slug) VALUES($1,$2,$3,$4,$5)",
      [ownerId, site.sourceId, site.fingerprint, site.targetId, site.targetSlug],
    );
  }
}
