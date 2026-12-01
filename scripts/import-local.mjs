import { DatabaseSync } from "node:sqlite";
import { parseArgs } from "node:util";
import pg from "pg";
import {
  signedCloudRequest,
  CloudinaryRequestError,
} from "../lib/cloudinary-transport.ts";
import { cloudMediaFolder, cloudMediaPublicId } from "../lib/cloudinary-folders.ts";
import { mediaContextSchema } from "../lib/media-context.ts";

import { ImportError, planMerge, saveReceipts } from "./merge-local.mjs";
const usage =
  "npm run db:import-local -- --owner you@example.com [--file .local/workspace.sqlite] [--merge] [--apply]";
const safeId = /^[a-zA-Z0-9_-]{1,100}$/;

function optionalRows(db, table) {
  // Only fixed, internal table names reach this helper.
  const exists = db
    .prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?")
    .get(table);
  return exists ? db.prepare(`SELECT * FROM ${table}`).all() : [];
}

// Follow the image-bearing fields in the persisted theme, editor blocks, and media library.
// Ordinary text and alt text can also mention a local URL and belong to the author.
function rewriteUploads(record, siteId, urls, onReference) {
  const output = structuredClone(record);
  function replace(url, section) {
    if (
      typeof url !== "string" ||
      !/^\/api\/images\/[a-zA-Z0-9_-]{1,100}$/.test(url)
    )
      return url;
    const found = urls.get(siteId)?.get(url);
    if (!found)
      throw new ImportError(
        `Missing local image in the library for website ${siteId}.`,
      );
    if (onReference && section) onReference(url, section);
    return found;
  }
  function replaceField(object, key, section) {
    if (typeof object[key] === "string") object[key] = replace(object[key], section);
  }
  function replaceBlocks(blocks = []) {
    for (const block of blocks) {
      replaceField(block, "url", "content");
      for (const shot of block.screenshots ?? []) replaceField(shot, "url", "screenshots");
      for (const item of block.downloadContent ?? []) replaceField(item, "url", "downloads");
    }
  }
  const theme = output.theme?.appfire ?? output.theme?.appyn;
  if (theme) {
    output.theme.appfire = theme;
    delete output.theme.appyn;
    replaceField(theme, "logo", "branding");
    replaceField(theme, "footerLogo", "branding");
    replaceField(theme, "favicon", "branding");
    if (theme.covers) theme.covers = theme.covers.map((url) => replace(url, "covers"));
    for (const banner of Object.values(theme.ads ?? {})) {
      replaceField(banner, "desktop", "advertisements");
      replaceField(banner, "mobile", "advertisements");
    }
    for (const box of theme.permanentBoxes ?? []) replaceBlocks(box.blocks);
  }
  replaceField(output, "url");
  replaceField(output, "coverImage", "cover");
  replaceBlocks(output.blocks);
  for (const box of output.customBoxes ?? []) replaceBlocks(box.blocks);
  return output;
}

// Legacy SQLite assets have no upload context. An image shared between
// multiple locations belongs in the website's general media folder.
function importContexts(state) {
  const folders = new Map();
  for (const site of state.sites) folders.set(site.id, new Map());
  function collect(siteId, url, context) {
    const records = folders.get(siteId);
    const old = records.get(url);
    records.set(url, old && JSON.stringify(old) !== JSON.stringify(context) ? { kind: "library" } : context);
  }
  for (const site of state.sites) rewriteUploads(site, site.id, state.urls, (url, section) => {
    collect(site.id, url, { kind: "theme", section: section === "screenshots" || section === "downloads" ? "content" : section });
  });
  for (const entry of state.entries) rewriteUploads(entry, entry.siteId, state.urls, (url, section) => {
    collect(entry.siteId, url, { kind: "entry", entryId: entry.id, entryType: entry.type, section });
  });
  return folders;
}

function sourceSnapshot(db) {
  const raw = db.prepare("SELECT value FROM state WHERE id=1").get()?.value;
  if (!raw) throw new ImportError("The SQLite file contains no workspace.");
  const { sites, entries, media } = JSON.parse(raw);
  if (![sites, entries, media].every(Array.isArray))
    throw new ImportError("Invalid SQLite workspace.");
  const urls = new Map(sites.map((site) => [site.id, new Map()]));
  const imageLength = db.prepare(
    "SELECT length(bytes) AS size FROM images WHERE id=?",
  );
  let uploads = 0;
  for (const asset of media) {
    if (
      !safeId.test(asset.id) ||
      !safeId.test(asset.siteId) ||
      !urls.has(asset.siteId)
    )
      throw new ImportError(
        "Invalid media ID or website reference in the source.",
      );
    if (!asset.url.startsWith("/api/images/")) continue;
    if (
      asset.url !== "/api/images/" + asset.id ||
      !imageLength.get(asset.id)?.size
    )
      throw new ImportError(`Image ${asset.id} has no matching local upload.`);
    urls.get(asset.siteId).set(asset.url, asset.url);
    uploads++;
  }
  for (const site of sites) rewriteUploads(site, site.id, urls);
  for (const entry of entries) {
    if (!urls.has(entry.siteId))
      throw new ImportError("An entry refers to a missing website.");
    rewriteUploads(entry, entry.siteId, urls);
  }
  return {
    sites,
    entries,
    media,
    urls,
    uploads,
    domains: optionalRows(db, "site_domains").map(({ setup_options, ...row }) => {
      const options = JSON.parse(setup_options ?? "{}");
      // Keep the fingerprint of a pre-upgrade snapshot when the new column is empty.
      return Object.keys(options).length ? { ...row, setup_options: options } : row;
    }),
    feedback: optionalRows(db, "reader_feedback"),
    votes: optionalRows(db, "reader_votes"),
  };
}

async function uploadImage(publicId, bytes, folder) {
  const receipt = await signedCloudRequest("upload", publicId, bytes, folder);
  const prefix =
    "https://res.cloudinary.com/" +
    process.env.CLOUDINARY_CLOUD_NAME.trim() +
    "/image/upload/";
  const path = receipt.secure_url?.slice(prefix.length);
  if (
    receipt.public_id !== publicId ||
    !receipt.secure_url?.startsWith(prefix) ||
    path.replace(/^v\d+\//, "") !== publicId + ".webp"
  ) {
    throw new ImportError(`Unexpected Cloudinary receipt for ${publicId}.`);
  }
  if (receipt.existing) {
    // overwrite=false tests only the public ID. Compare the original before reusing an existing upload.
    const response = await fetch(receipt.secure_url, {
      redirect: "error",
      signal: AbortSignal.timeout(30_000),
    });
    if (!response.ok || !response.body)
      throw new ImportError("Could not check an existing Cloudinary image.");
    let offset = 0;
    for await (const chunk of response.body) {
      if (!bytes.subarray(offset, offset + chunk.length).equals(chunk))
        throw new ImportError(
          `Existing Cloudinary asset has different bytes: ${publicId}`,
        );
      offset += chunk.length;
    }
    if (offset !== bytes.length)
      throw new ImportError(
        `Existing Cloudinary asset has different bytes: ${publicId}`,
      );
  }
  return receipt.secure_url;
}

async function insertBatches(client, sql, records, ownerId) {
  for (let i = 0; i < records.length; i += 100) {
    const params = [JSON.stringify(records.slice(i, i + 100))];
    if (ownerId) params.push(ownerId);
    await client.query(sql, params);
  }
}

async function insertSnapshot(client, state, ownerId) {
  await insertBatches(
    client,
    `INSERT INTO public.studio_sites(id,owner_id,payload) SELECT s->>'id',$2,s - 'theme' FROM jsonb_array_elements($1) s`,
    state.sites,
    ownerId,
  );
  const library = state.media.map((asset) => {
    const managed = state.urls.get(asset.siteId).has(asset.url);
    return {
      asset: rewriteUploads(asset, asset.siteId, state.urls),
      cloudId: managed
        ? cloudMediaPublicId(ownerId, asset.siteId, asset.id)
        : null,
    };
  });
  await insertBatches(
    client,
    `INSERT INTO public.studio_media(id,site_id,owner_id,payload,cloud_id)
     SELECT x#>>'{asset,id}',x#>>'{asset,siteId}',$2,x->'asset',x->>'cloudId' FROM jsonb_array_elements($1) x`,
    library,
    ownerId,
  );
  await insertBatches(
    client,
    `UPDATE public.studio_sites SET payload=s FROM jsonb_array_elements($1) s WHERE owner_id=$2 AND id=s->>'id'`,
    state.sites.map((s) => rewriteUploads(s, s.id, state.urls)),
    ownerId,
  );
  await insertBatches(
    client,
    `INSERT INTO public.studio_entries(id,site_id,owner_id,payload)
     SELECT e->>'id',e->>'siteId',$2,e FROM jsonb_array_elements($1) e`,
    state.entries.map((e) => rewriteUploads(e, e.siteId, state.urls)),
    ownerId,
  );
  // Reissue DNS ownership challenges when crossing from local trust into a public deployment.
  await insertBatches(
    client,
    `INSERT INTO public.studio_domains(site_id,owner_id,hostname,record_type,record_value,setup_options)
     SELECT d->>'site_id',$2,d->>'hostname',d->>'record_type',d->>'record_value',coalesce(d->'setup_options','{}'::jsonb)
     FROM jsonb_array_elements($1) d`,
    state.domains,
    ownerId,
  );
  await insertBatches(
    client,
    `INSERT INTO public.studio_feedback(id,site_id,entry_id,kind,name,email,message,status,fingerprint,created_at)
     SELECT id,site_id,entry_id,kind,name,email,message,status,fingerprint,created_at FROM jsonb_populate_recordset(NULL::public.studio_feedback,$1)`,
    state.feedback,
  );
  await insertBatches(
    client,
    `INSERT INTO private.studio_votes(site_id,entry_id,reader_key,stars,created_at)
     SELECT v->>'site_id',v->>'entry_id',v->>'reader_key',(v->>'stars')::smallint,to_timestamp((v->>'created_at')::bigint/1000.0)
     FROM jsonb_array_elements($1) v`,
    state.votes,
  );
}

async function runImport(db, source, email, { merge, apply }) {
  const address =
    process.env.DATABASE_URL_UNPOOLED?.trim() ||
    process.env.DATABASE_URL?.trim();
  if (!address)
    throw new ImportError(
      "Set the destination DATABASE_URL and run npm run db:setup first.",
    );
  let url;
  try {
    url = new URL(address);
  } catch {
    throw new ImportError("Invalid destination DATABASE_URL.");
  }
  if (!["postgres:", "postgresql:"].includes(url.protocol) || !url.hostname)
    throw new ImportError("Invalid destination DATABASE_URL.");
  if (!["localhost", "127.0.0.1", "[::1]"].includes(url.hostname))
    url.searchParams.set("sslmode", "verify-full");
  const client = new pg.Client({
    connectionString: url.href,
    enableChannelBinding: true,
    connectionTimeoutMillis: 15000,
  });
  await client.connect();
  try {
    await client.query(apply ? "BEGIN" : "BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
    if (apply) await client.query("LOCK TABLE public.studio_sites IN SHARE ROW EXCLUSIVE MODE");
    if (!merge && (await client.query("SELECT 1 FROM public.studio_sites LIMIT 1")).rowCount)
      throw new ImportError("Choose an empty Neon content database or explicitly use --merge.");
    const { rows: owners } = await client.query(
      "SELECT id FROM private.studio_admins WHERE enabled AND email=$1" + (apply ? " FOR SHARE" : ""), [email],
    );
    if (!owners.length)
      throw new ImportError(
        "Add the selected Google administrator to the destination allowlist first.",
      );
    const ownerId = owners[0].id;
    let state = source;
    let plan;
    if (merge) {
      ({ state, plan } = await planMerge(client, db, source, ownerId));
      for (const site of plan) console.log(JSON.stringify({
        action: site.skipped ? "already imported" : "add",
        sourceId: site.sourceId, targetId: site.targetId, sourceSlug: site.sourceSlug, targetSlug: site.targetSlug,
      }));
      if (!apply || !state.sites.length) {
        await client.query("ROLLBACK");
        return;
      }
      await saveReceipts(client, ownerId, plan);
    }
    const uploads = state.media.filter((asset) => asset.url.startsWith("/api/images/"));
    if (merge && uploads.length) {
      // Exercise the same constraints and triggers on the whole snapshot before cloud writes.
      await client.query("SAVEPOINT validate_import");
      await insertSnapshot(client, state, ownerId);
      await client.query("ROLLBACK TO SAVEPOINT validate_import");
    }
    const image = db.prepare("SELECT bytes FROM images WHERE id=?");
    const sitesById = new Map(state.sites.map(site => [site.id, site]));
    const inferred = uploads.length ? importContexts(state) : new Map();
    for (const asset of uploads) {
      const sourceContext = asset.uploadContext ?? inferred.get(asset.siteId)?.get(asset.url);
      const context = sourceContext && mediaContextSchema.parse(sourceContext);
      const uploaded = await uploadImage(
        cloudMediaPublicId(ownerId, asset.siteId, asset.id), Buffer.from(image.get(asset.id).bytes),
        cloudMediaFolder(sitesById.get(asset.siteId), context),
      );
      state.urls.get(asset.siteId).set(asset.url, uploaded);
    }
    await insertSnapshot(client, state, ownerId);
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    await client.end();
  }
}

async function main() {
  const { values } = parseArgs({
    options: {
      owner: { type: "string" },
      file: { type: "string", default: ".local/workspace.sqlite" },
      apply: { type: "boolean" },
      merge: { type: "boolean" },
      help: { type: "boolean" },
    },
  });
  if (values.help) {
    console.log(usage);
    return;
  }
  const email = values.owner?.trim().toLowerCase();
  if (!email || !/^[^\s@]+@[^\s@]+$/.test(email)) throw new ImportError(usage);
  const db = new DatabaseSync(values.file, { readOnly: true });
  try {
    db.exec("PRAGMA query_only=ON; BEGIN");
    const state = sourceSnapshot(db);
    console.log(
      `${state.sites.length} websites, ${state.entries.length} entries, ${state.media.length} media items, ${state.uploads} Cloudinary uploads, ${state.domains.length} domain settings, ${state.feedback.length} feedback items, ${state.votes.length} votes.`,
    );
    if (values.apply || values.merge) await runImport(db, state, email, values);
    console.log(values.apply ? "Import complete." : "Dry run complete. Add --apply to import this snapshot.");
  } finally {
    db.close();
  }
}

main().catch((error) => {
  console.error(
    error instanceof ImportError || error instanceof CloudinaryRequestError
      ? error.message
      : "Local workspace import failed. Check the source, destination schema and credentials." +
          (error.code ? ` (${error.code})` : ""),
  );
  process.exitCode = 1;
});
