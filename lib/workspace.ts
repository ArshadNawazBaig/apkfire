import { artworkAliases, withCurrentArtwork } from "./theme-compatibility";
import "server-only";
import { headers } from "next/headers";
import type { DatabaseQueries } from "./neon";
import {
  addLocalMedia,
  assertSite,
  localMutation,
  localDatabase,
  readLocal,
} from "./local-store";
import { checkLocalHost, localAdminEmail, neonConfigured, StudioError } from "./server-config";
import { databaseError, neonPool, withTransaction } from "./neon";
import { getAdminUser } from "./admin-session";
import { removeCloudImage, uploadCloudImage } from "./cloudinary";
import { cloudMediaFolder, cloudMediaPublicId } from "./cloudinary-folders";
import type { MediaUploadContext } from "./media-context";
import { timestampEntry } from "./entry-dates";
import {
  assignEntryCategory,
  categoryHistoryChanged,
  requireDistinctCategories,
} from "./category-integrity";
import { normalizeSite, normalizeEditedSite } from "./theme-defaults";
import { enrichDemoEntry } from "./seed";
import type { Entry, MediaAsset, Site, Workspace } from "./types";
import type { Mutation } from "./validation";
import type { WorkspaceChange } from "./workspace-changes";

type Owner = NonNullable<Awaited<ReturnType<typeof getAdminUser>>>;
export type WorkspaceSession = { user: Owner } | null;

type WorkspaceRow =
  | { kind: "site"; payload: Site }
  | { kind: "entry"; payload: Entry }
  | { kind: "media"; payload: MediaAsset };

async function readConnected(user: Owner | null): Promise<Workspace> {
  const state: Workspace = {
    sites: [],
    entries: [],
    media: [],
    mode: "connected",
    googleSignIn: true,
    user: user ? { name: user.name, email: user.email, isSuperAdmin: user.isSuperAdmin } : null,
  };
  if (!user) return state;
  // One statement gives the editor a consistent snapshot of its owner's workspace.
  const { rows } = await neonPool()
    .query<WorkspaceRow>(
      `SELECT kind, payload FROM (
       SELECT 'site' AS kind, id AS site_id, id, payload FROM studio_sites WHERE owner_id=$1
       UNION ALL
       SELECT 'entry',site_id,id,payload FROM studio_entries WHERE owner_id=$1
       UNION ALL
       SELECT 'media',site_id,id,payload FROM studio_media WHERE owner_id=$1
     ) AS workspace ORDER BY kind,site_id,id`,
      [user.id],
    )
    .catch((error) => {
      throw databaseError(error);
    });
  for (const row of rows) {
    if (row.kind === "site") state.sites.push(normalizeSite(row.payload));
    else if (row.kind === "entry")
      state.entries.push(enrichDemoEntry(row.payload));
    else state.media.push(withCurrentArtwork(row.payload));
  }
  return state;
}

async function localWorkspace(state?: Workspace): Promise<Workspace> {
  if (!localAdminEmail()) return state ?? readLocal();
  const user = await getAdminUser();
  if (!user) return { mode: "local", googleSignIn: true, user: null, sites: [], entries: [], media: [] };
  return { ...(state ?? readLocal()), googleSignIn: true, user: { name: user.name, email: user.email } };
}

export async function getWorkspace(): Promise<Workspace> {
  if (neonConfigured()) return readConnected(await getAdminUser());
  checkLocalHost(await headers());
  return localWorkspace();
}

export async function writerSession(): Promise<WorkspaceSession> {
  const connected = neonConfigured();
  if (!connected) {
    checkLocalHost(await headers());
    if (!localAdminEmail()) return null;
  }
  const user = await getAdminUser();
  if (!user) throw new StudioError(401, "Sign in with Google to continue.");
  return connected ? { user } : null;
}

export async function verifySite(session: WorkspaceSession, siteId: string) {
  if (!session) {
    const site = localDatabase()
      .prepare(
        "SELECT 1 FROM state, json_each(state.value,'$.sites') s WHERE state.id=1 AND s.value->>'id'=? LIMIT 1",
      )
      .get(siteId);
    if (!site) throw new StudioError(404, "This website could not be found.");
    return;
  }
  const result = await neonPool()
    .query("SELECT 1 FROM studio_sites WHERE id=$1 AND owner_id=$2", [
      siteId,
      session.user.id,
    ])
    .catch((error) => {
      throw databaseError(error);
    });
  if (!result.rowCount)
    throw new StudioError(404, "This website could not be found.");
}

export async function mediaDestination(session: WorkspaceSession, siteId: string, context?: MediaUploadContext) {
  if (!session) {
    await verifySite(session, siteId);
    return { context };
  }
  // One ownership-scoped lookup. A new editor draft has no entry row yet.
  const { rows } = await neonPool().query<{
    name: string; slug: string; entryType: Entry["type"] | null;
  }>(
    `SELECT s.payload->>'name' AS name, s.slug, e.payload->>'type' AS "entryType"
     FROM studio_sites s LEFT JOIN studio_entries e ON e.site_id=s.id AND e.owner_id=s.owner_id AND e.id=$3
     WHERE s.id=$1 AND s.owner_id=$2`,
    [siteId, session.user.id, context?.kind === "entry" ? context.entryId : null],
  ).catch((error) => { throw databaseError(error); });
  const site = rows[0];
  if (!site) throw new StudioError(404, "This website could not be found.");
  const record = context?.kind === "entry" && site.entryType
    ? { ...context, entryType: site.entryType } : context;
  return { context: record, folder: cloudMediaFolder(site, record) };
}

async function saveSite(
  client: DatabaseQueries,
  ownerId: string,
  change: Extract<Mutation, { action: "saveSite" }>,
) {
  if (change.seedDemo)
    throw new StudioError(
      400,
      "The bundled demo catalog is available in the local workspace.",
    );
  const siteId = change.site.id;
  const found = await client.query<{ payload: Site }>(
    "SELECT payload FROM studio_sites WHERE id=$1 AND owner_id=$2 FOR UPDATE",
    [siteId, ownerId],
  );
  const previous = found.rows[0] && normalizeSite(found.rows[0].payload);
  if (
    change.expectedRevision !== undefined &&
    (!previous || (previous.revision ?? null) !== change.expectedRevision)
  ) {
    throw new StudioError(
      409,
      "This website changed in another tab. Reload the workspace before saving.",
    );
  }
  const site = normalizeEditedSite(change.site, previous);
  if (previous && categoryHistoryChanged(previous, site)) {
    const { rows } = await client.query<{ category: string }>(
      `SELECT DISTINCT payload->>'category' AS category FROM studio_entries
       WHERE owner_id=$1 AND site_id=$2 AND payload->>'type'='post' AND payload->>'category' IS NOT NULL`,
      [ownerId, siteId],
    );
    requireDistinctCategories(
      previous,
      site,
      rows.map(({ category }) => ({ siteId, type: "post", category })),
    );
  }
  const result = previous
    ? await client.query<{ payload: Site }>(
        "UPDATE studio_sites SET payload=$3 WHERE id=$1 AND owner_id=$2 RETURNING payload",
        [siteId, ownerId, site],
      )
    : await client.query<{ payload: Site }>(
        "INSERT INTO studio_sites (id,owner_id,payload) VALUES ($1,$2,$3) RETURNING payload",
        [siteId, ownerId, site],
      );
  return normalizeSite(result.rows[0].payload);
}

async function saveEntry(
  client: DatabaseQueries,
  ownerId: string,
  site: Site,
  change: Extract<Mutation, { action: "saveEntry" }>,
) {
  const { entry, siteId, expectedUpdatedAt } = change;
  if (entry.siteId !== siteId)
    throw new StudioError(400, "This entry belongs to a different website.");
  const { rows } = await client.query<{ payload: Entry }>(
    "SELECT payload FROM studio_entries WHERE site_id=$1 AND id=$2 AND owner_id=$3 FOR UPDATE",
    [siteId, entry.id, ownerId],
  );
  const previous = rows[0]?.payload;
  if (
    expectedUpdatedAt !== undefined &&
    (previous?.updatedAt ?? null) !== expectedUpdatedAt
  )
    throw new StudioError(
      409,
      "This entry changed in another tab. Reload it before saving.",
    );
  const assigned = assignEntryCategory(
    entry,
    previous,
    site.theme.appfire?.categoryChanges,
  );
  const payload = timestampEntry(assigned, previous);
  await client.query(
    `INSERT INTO studio_entries (site_id,id,owner_id,payload) VALUES ($1,$2,$3,$4)
     ON CONFLICT (site_id,id) DO UPDATE SET payload=EXCLUDED.payload
     WHERE studio_entries.owner_id=EXCLUDED.owner_id`,
    [siteId, entry.id, ownerId, payload],
  );
  return enrichDemoEntry(payload);
}

async function markImageForRemoval(
  client: DatabaseQueries,
  ownerId: string,
  siteId: string,
  id: string,
) {
  const args = [ownerId, siteId, id];
  const { rows } = await client.query<{ url: string; cloud_id: string | null }>(
    `SELECT payload->>'url' AS url, cloud_id FROM studio_media
     WHERE owner_id=$1 AND site_id=$2 AND id=$3 FOR UPDATE`,
    args,
  );
  const asset = rows[0];
  if (!asset) throw new StudioError(404, "Image could not be found.");
  const references = await client.query(
    `SELECT 1 FROM studio_entries WHERE owner_id=$1 AND site_id=$2 AND EXISTS (SELECT 1 FROM studio_entry_images(payload) AS image WHERE image = ANY($3::text[]))
     UNION ALL
     SELECT 1 FROM studio_sites WHERE owner_id=$1 AND id=$2 AND EXISTS (SELECT 1 FROM studio_theme_images(payload) AS image WHERE image = ANY($3::text[])) LIMIT 1`,
    [ownerId, siteId, artworkAliases(asset.url)],
  );
  if (references.rowCount)
    throw new StudioError(
      409,
      "Remove this image from the website theme or its content before deleting it.",
    );
  if (asset.cloud_id === null) {
    await client.query(
      "DELETE FROM studio_media WHERE owner_id=$1 AND site_id=$2 AND id=$3",
      args,
    );
    return undefined;
  }
  // A different cloud could report "not found" even while the original still exists.
  const deliveryCloud = /^https:\/\/res\.cloudinary\.com\/([^/]+)\//i.exec(asset.url)?.[1];
  if (deliveryCloud && deliveryCloud !== process.env.CLOUDINARY_CLOUD_NAME?.trim()) {
    throw new StudioError(
      503,
      "Connect the Cloudinary account that stores this image, then retry deleting it.",
    );
  }
  await client.query(
    "UPDATE studio_media SET deleting=true WHERE owner_id=$1 AND site_id=$2 AND id=$3",
    args,
  );
  return asset.cloud_id;
}

function localChanges(change: Mutation, state: Workspace): WorkspaceChange {
  switch (change.action) {
    case "saveSite": {
      const site = assertSite(state, change.site.id);
      if (!change.seedDemo) return { action: "saveSite", site };
      return {
        action: "saveSite",
        site,
        entries: state.entries.filter((entry) => entry.siteId === site.id),
        media: state.media.filter((asset) => asset.siteId === site.id),
      };
    }
    case "saveEntry":
      return {
        action: "saveEntry",
        entry: state.entries.find(
          (e) => e.siteId === change.siteId && e.id === change.entry.id,
        )!,
      };
    case "updateMedia":
      return {
        action: "saveMedia",
        asset: state.media.find(
          (m) => m.siteId === change.siteId && m.id === change.id,
        )!,
      };
    case "deleteSite":
      return { action: change.action, siteId: change.siteId };
    default:
      return { action: change.action, siteId: change.siteId, id: change.id };
  }
}

export async function changeWorkspace(
  session: WorkspaceSession,
  change: Mutation,
  changesOnly = false,
): Promise<Workspace | WorkspaceChange> {
  if (!session) {
    const state = localMutation(change);
    return changesOnly ? localChanges(change, state) : localWorkspace(state);
  }
  const ownerId = session.user.id;
  let deletingCloudId: string | undefined;
  let committed: WorkspaceChange;
  try {
    committed = await withTransaction<WorkspaceChange>(async (client) => {
      if (change.action === "saveSite")
        return {
          action: "saveSite",
          site: await saveSite(client, ownerId, change),
        };
      // All content/category edits lock the same parent, including deletion of a website.
      const siteId = change.siteId;
      const { rows } = await client.query<{ payload: Site }>(
        "SELECT payload FROM studio_sites WHERE id=$1 AND owner_id=$2 FOR UPDATE",
        [siteId, ownerId],
      );
      const site = rows[0]?.payload;
      if (!site) throw new StudioError(404, "This website could not be found.");
      switch (change.action) {
        case "deleteSite":
          if ((site.revision ?? null) !== change.expectedRevision)
            throw new StudioError(
              409,
              "This website changed in another tab. Reload the workspace before deleting it.",
            );
          await client.query(
            "DELETE FROM studio_sites WHERE owner_id=$1 AND id=$2",
            [ownerId, siteId],
          );
          return { action: "deleteSite", siteId };
        case "saveEntry":
          return {
            action: "saveEntry",
            entry: await saveEntry(client, ownerId, normalizeSite(site), change),
          };
        case "deleteEntry": {
          const result = await client.query(
            `DELETE FROM studio_entries WHERE owner_id=$1 AND site_id=$2 AND id=$3
               AND ($4::text IS NULL OR payload->>'updatedAt'=$4)`,
            [ownerId, siteId, change.id, change.expectedUpdatedAt ?? null],
          );
          if (
            !result.rowCount &&
            change.expectedUpdatedAt &&
            (
              await client.query(
                "SELECT 1 FROM studio_entries WHERE owner_id=$1 AND site_id=$2 AND id=$3",
                [ownerId, siteId, change.id],
              )
            ).rowCount
          )
            throw new StudioError(
              409,
              "This entry changed. Reload it before deleting it.",
            );
          return { action: "deleteEntry", siteId, id: change.id };
        }
        case "updateMedia": {
          const result = await client.query(
            `UPDATE studio_media SET payload=jsonb_set(payload,'{alt}',to_jsonb($4::text))
             WHERE owner_id=$1 AND site_id=$2 AND id=$3 AND NOT deleting RETURNING payload`,
            [ownerId, siteId, change.id, change.alt],
          );
          if (!result.rowCount) {
            const asset = await client.query(
              "SELECT 1 FROM studio_media WHERE owner_id=$1 AND site_id=$2 AND id=$3",
              [ownerId, siteId, change.id],
            );
            if (!asset.rowCount)
              throw new StudioError(404, "Image could not be found.");
            throw new StudioError(
              409,
              "A previous image removal is pending. Retry deleting the image.",
            );
          }
          return { action: "saveMedia", asset: withCurrentArtwork(result.rows[0].payload) };
        }
        case "deleteMedia":
          deletingCloudId = await markImageForRemoval(
            client,
            ownerId,
            siteId,
            change.id,
          );
          return { action: "deleteMedia", siteId, id: change.id };
      }
    });
    if (change.action === "deleteMedia" && deletingCloudId) {
      // Keep the marker across timeouts. A retry can finish even if Cloudinary already deleted the file.
      await removeCloudImage(deletingCloudId);
      await neonPool().query(
        "DELETE FROM studio_media WHERE owner_id=$1 AND site_id=$2 AND id=$3 AND cloud_id=$4 AND deleting",
        [ownerId, change.siteId, change.id, deletingCloudId],
      );
    }
  } catch (error) {
    throw databaseError(error);
  }
  if (changesOnly) return committed;
  const state = await readConnected(session.user);
  if (committed.action === "saveSite") {
    const saved = committed.site;
    state.sites = state.sites.map((item) =>
      item.id === saved.id ? saved : item,
    );
  }
  return state;
}

export async function storeImage(
  session: WorkspaceSession,
  siteId: string,
  bytes: Buffer,
  name: string,
  alt: string,
  destination: Awaited<ReturnType<typeof mediaDestination>>,
  changesOnly = false,
) {
  const id = crypto.randomUUID();
  const asset: MediaAsset = {
    id,
    siteId,
    url: "/api/images/" + id,
    size: bytes.length,
    name,
    alt,
    createdAt: new Date().toISOString(),
    ...(destination.context ? { uploadContext: destination.context } : {}),
  };
  if (!session) {
    const state = addLocalMedia(asset, bytes);
    return changesOnly
      ? { action: "saveMedia", asset }
      : { ...(await localWorkspace(state)), uploadedAssetId: id };
  }
  const ownerId = session.user.id;
  const cloudId = cloudMediaPublicId(ownerId, siteId, id);
  if (!destination.folder) throw new StudioError(500, "The image folder is missing.");
  asset.url = await uploadCloudImage(cloudId, bytes, destination.folder);
  // Serialize the insert and recovery probe for this upload. A pool connection
  // can fail after sending COMMIT but before the client receives the result.
  const lockUpload = (client: DatabaseQueries) =>
    client.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [
      cloudId,
    ]);
  try {
    await withTransaction(async (client) => {
      await lockUpload(client);
      await client.query(
        "INSERT INTO studio_media (id,owner_id,site_id,payload,cloud_id) VALUES ($1,$2,$3,$4,$5)",
        [id, ownerId, siteId, asset, cloudId],
      );
    });
  } catch (error) {
    const receipt = await withTransaction(async (client) => {
      await lockUpload(client);
      return client.query(
        "SELECT 1 FROM studio_media WHERE owner_id=$1 AND site_id=$2 AND id=$3 AND cloud_id=$4",
        [ownerId, siteId, id, cloudId],
      );
    }).catch((cause) => {
      throw databaseError(cause);
    });
    if (!receipt.rowCount) {
      await removeCloudImage(cloudId);
      throw databaseError(error);
    }
  }
  return changesOnly
    ? { action: "saveMedia", asset }
    : { ...(await readConnected(session.user)), uploadedAssetId: id };
}
