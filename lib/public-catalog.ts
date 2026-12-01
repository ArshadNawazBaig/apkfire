import { canonicalArtworkUrl } from "./theme-compatibility";
import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import {
  cardArtwork,
  summarizeEntry,
  type EntrySummary,
} from "@/components/public/paths";
import { destinationKey } from "./catalog-shortlinks";
import { localDatabase } from "./local-store";
import { neonPool, publicReaderSchema, withTransaction } from "./neon";
import { httpsAddress } from "./publishing-options";
import { enrichDemoEntry, originalGuideIds } from "./seed";
import { checkLocalHost, neonConfigured } from "./server-config";
import { entryKind, normalizeSite } from "./theme-defaults";
import type { AppVersion, Entry, Site } from "./types";

type ReaderSite = { site: Site; revision: string; hostname?: string };
export type CatalogCard = EntrySummary & { canonical?: string };

function localRevision() {
  // data_version covers other connections; total_changes covers writes on this connection.
  const db = localDatabase();
  const row = db
    .prepare(
      "select data_version, total_changes() as changes from pragma_data_version"
    )
    .get()!;
  return `local:${row.data_version}:${row.changes}`;
}

const localSiteRows = cache(async () => {
  checkLocalHost(await headers());
  const rows = localDatabase()
    .prepare(
      "select site.value from state, json_each(state.value, '$.sites') site where state.id=1"
    )
    .all();
  return rows.map((row) => normalizeSite(JSON.parse(String(row.value))));
});

export const getPublicSite = cache(
  async (slug: string): Promise<ReaderSite | null> => {
    if (!neonConfigured()) {
      const site = (await localSiteRows()).find((item) => item.slug === slug);
      return site ? { site, revision: localRevision() } : null;
    }
    const { rows } = await neonPool().query<{
      payload: Site;
      catalog_revision: string;
      hostname: string | null;
    }>(
      `select s.payload, s.catalog_revision, d.hostname from ${publicReaderSchema}.studio_sites s
       left join ${publicReaderSchema}.studio_domains d on d.site_id=s.id and d.verified_at is not null
       where s.slug=$1`,
      [slug]
    );
    return rows[0]
      ? {
          site: normalizeSite(rows[0].payload),
          revision: String(rows[0].catalog_revision),
          hostname: rows[0].hostname ?? undefined,
        }
      : null;
  }
);

export const getPublicSites = cache(async (): Promise<Site[]> => {
  if (!neonConfigured()) return localSiteRows();
  const { rows } = await neonPool().query<{ payload: Site }>(
    `select payload from ${publicReaderSchema}.studio_sites order by id`
  );
  return rows.map((row) => normalizeSite(row.payload));
});

const localPublished = `
  from state, json_each(state.value, '$.entries') entry
  where state.id=1 and entry.value->>'siteId'=? and entry.value->>'status'='published'`;

export const getPublishedEntry = cache(
  async (siteId: string, slug: string): Promise<Entry | null> => {
    if (!neonConfigured()) {
      const row = localDatabase()
        .prepare(
          "select entry.value " +
            localPublished +
            " and entry.value->>'slug'=? limit 1"
        )
        .get(siteId, slug);
      return row ? enrichDemoEntry(JSON.parse(String(row.value))) : null;
    }
    const { rows } = await neonPool().query<{ payload: Entry }>(
      `select payload from ${publicReaderSchema}.studio_entries where site_id=$1 and slug=$2 and status='published'`,
      [siteId, slug]
    );
    return rows[0] ? enrichDemoEntry(rows[0].payload) : null;
  }
);

const localCardFields = [
  "id",
  "siteId",
  "type",
  "title",
  "slug",
  "excerpt",
  "status",
  "category",
  "coverImage",
  "author",
  "createdAt",
  "updatedAt",
  "publishedAt",
  "tags",
  "postKind",
];
const localGameFields = [
  "text",
  "version",
  "publisher",
  "size",
  "rating",
  "ratingCount",
  "mod",
];

// Field names are fixed by the card contract. Only the site ID is request input.
function localCardProjection(fields: string[], source: "entry" | "game") {
  return fields
    .map((field) => `'${field}', ${source}.value->'${field}'`)
    .join(", ");
}

const localCardsSql = `select json_object(
  ${localCardProjection(
    localCardFields,
    "entry"
  )}, 'canonical', entry.value->'$.seo.canonical',
  'game', (select json_object(${localCardProjection(localGameFields, "game")},
           'screenshot', game.value->'$.screenshots[0].url')
           from json_each(entry.value, '$.blocks') game where game.value->>'type'='game' limit 1)
) as card ${localPublished}`;

// The original guide fixtures can acquire a game block and release links when read.
// Check only their fixed IDs and only rows missing the version on a modern sample.
const oldSampleGames = cache(async (siteId: string): Promise<Entry[]> => {
  const ids = originalGuideIds(siteId);
  if (!ids.length) return [];
  let entries: Entry[];
  if (neonConfigured()) {
    const { rows } = await neonPool().query<{ payload: Entry }>(
      `select payload from ${publicReaderSchema}.studio_entries where site_id=$1 and id = any($2::text[])
       and status='published' and card->>'createdAt'=card->>'updatedAt'
       and card#>>'{game,version}' is null`,
      [siteId, ids]
    );
    entries = rows.map((row) => row.payload);
  } else {
    const rows = localDatabase()
      .prepare(
        "select entry.value " +
          localPublished +
          `
       and entry.value->>'id' in (select value from json_each(?))
       and entry.value->>'createdAt'=entry.value->>'updatedAt'
       and not exists (select 1 from json_each(entry.value, '$.blocks') game
         where game.value->>'type'='game' and game.value->>'version' is not null)`
      )
      .all(siteId, JSON.stringify(ids));
    entries = rows.map((row) => JSON.parse(String(row.value)));
  }
  return entries.flatMap((entry) => {
    const upgraded = enrichDemoEntry(entry);
    return upgraded === entry ? [] : [upgraded];
  });
});

async function readCards(siteId: string): Promise<CatalogCard[]> {
  if (!neonConfigured()) {
    const rows = localDatabase().prepare(localCardsSql).iterate(siteId);
    return Array.from(rows, (row) => {
      const card: CatalogCard = JSON.parse(
        String(row.card),
        (_key, value) => value ?? undefined
      );
      const game = card.game as
        | (CatalogCard["game"] & { screenshot?: string })
        | undefined;
      card.coverImage = canonicalArtworkUrl(card.coverImage);
      card.featureImage = canonicalArtworkUrl(cardArtwork(card.coverImage, game?.screenshot));
      if (game) delete game.screenshot;
      card.postKind ??= game ? "app" : "blog";
      return card;
    });
  }
  // Each batch uses the same snapshot when an editor publishes during a cold read.
  return withTransaction(async (db) => {
    await db.query(
      "set transaction isolation level repeatable read, read only"
    );
    const cards: CatalogCard[] = [];
    const batchSize = 512;
    let after = "";
    for (;;) {
      const { rows } = await db.query<{ card: CatalogCard }>(
        `select card from ${publicReaderSchema}.studio_entries
         where site_id=$1 and status='published' and id>$2
         order by id limit $3`,
        [siteId, after, batchSize]
      );
      for (const { card } of rows) {
        card.coverImage = canonicalArtworkUrl(card.coverImage);
        card.featureImage = canonicalArtworkUrl(cardArtwork(card.coverImage, card.featureImage));
        cards.push(card);
      }
      if (rows.length < batchSize) return cards;
      after = cards[cards.length - 1].id;
    }
  });
}

// The revision comes from the database on every reader request. Concurrent cold reads
// share one Promise; failed loads are discarded, and inactive sites are evicted.
const catalogCache = new Map<
  string,
  { revision: string; cards: Promise<CatalogCard[]> }
>();
export function getPublishedCards(siteId: string, revision: string) {
  const current = catalogCache.get(siteId);
  catalogCache.delete(siteId);
  if (current?.revision === revision) {
    catalogCache.set(siteId, current);
    return current.cards;
  }
  if (catalogCache.size >= 12)
    catalogCache.delete(catalogCache.keys().next().value!);
  const cards = readCards(siteId)
    .then(async (rows) => {
      const legacy = await oldSampleGames(siteId);
      if (legacy.length) {
        const byId = new Map(legacy.map((entry) => [entry.id, entry]));
        for (const [index, card] of rows.entries()) {
          const entry = byId.get(card.id);
          if (entry)
            rows[index] = {
              ...summarizeEntry(entry),
              canonical: entry.seo.canonical,
            };
        }
      }
      return rows;
    })
    .catch((error) => {
      if (catalogCache.get(siteId)?.cards === cards)
        catalogCache.delete(siteId);
      throw error;
    });
  catalogCache.set(siteId, { revision, cards });
  return cards;
}

type SitemapEntry = Pick<
  Entry,
  "slug" | "type" | "siteId" | "category" | "tags" | "updatedAt"
> & {
  postKind: "app" | "blog";
  canonical?: string;
  versions?: Pick<AppVersion, "version" | "date">[];
};

export async function getSitemapEntries(
  siteId: string
): Promise<SitemapEntry[]> {
  let entries: SitemapEntry[];
  if (!neonConfigured()) {
    const fields = ["slug", "siteId", "category", "tags", "updatedAt", "type"];
    const rows = localDatabase()
      .prepare(
        `select json_object(${localCardProjection(fields, "entry")},
        'canonical', entry.value->'$.seo.canonical',
        'postKind', coalesce(entry.value->>'postKind', case when exists (
          select 1 from json_each(entry.value, '$.blocks') b where b.value->>'type'='game'
        ) then 'app' else 'blog' end),
        'versions', (select json_group_array(json_object('version', v.value->'version', 'date', v.value->'date'))
          from json_each((select b.value from json_each(entry.value, '$.blocks') b
            where b.value->>'type'='game' limit 1), '$.versions') v)
       ) as route ${localPublished} and entry.value->>'$.seo.noindex' is not 1`
      )
      .all(siteId);
    entries = rows.map((row) =>
      JSON.parse(String(row.route), (_key, value) => value ?? undefined)
    );
  } else {
    const { rows } = await neonPool().query<SitemapEntry>(
      `select slug, site_id as "siteId", card->>'type' as type, card->>'postKind' as "postKind",
        card->>'category' as category, card->'tags' as tags, card->>'updatedAt' as "updatedAt",
        card->>'canonical' as canonical,
        reader_routes->'versions' as versions
     from ${publicReaderSchema}.studio_entries where site_id=$1 and status='published'
       and reader_routes->>'noindex' is distinct from 'true' order by id`,
      [siteId]
    );
    entries = rows;
  }
  for (const original of await oldSampleGames(siteId)) {
    const route = entries.find((item) => item.slug === original.slug);
    if (route) {
      route.postKind = entryKind(original);
      route.versions = original.blocks.find((b) => b.type === "game")?.versions;
    }
  }
  return entries;
}

export async function publicDestination(siteId: string, key: string) {
  if (!/^[a-z0-9]{1,13}$/.test(key)) return null;
  let urls: string[];
  if (neonConfigured()) {
    const { rows } = await neonPool().query<{ url: string }>(
      `select distinct url from ${publicReaderSchema}.studio_entries e
       cross join lateral jsonb_array_elements_text(reader_routes->'urls') url
       where e.site_id=$1 and e.status='published'`,
      [siteId]
    );
    urls = rows.map((row) => row.url);
  } else {
    const rows = localDatabase()
      .prepare(
        `select distinct link.value->>'url' as url
       from state, json_each(state.value,'$.entries') entry,
         json_each(entry.value,'$.blocks') game,
         json_each(game.value) fields, json_each(fields.value) link
       where state.id=1 and entry.value->>'siteId'=? and entry.value->>'status'='published'
         and game.value->>'type'='game' and fields.key in ('downloads','versions')
         and link.value->>'url' is not null`
      )
      .all(siteId);
    urls = rows.map((row) => String(row.url));
  }
  for (const entry of await oldSampleGames(siteId)) {
    const game = entry.blocks.find((block) => block.type === "game");
    for (const link of [...(game?.downloads ?? []), ...(game?.versions ?? [])])
      urls.push(link.url);
  }
  const matches = new Set<string>();
  for (const raw of urls) {
    const url = httpsAddress(raw);
    if (url && destinationKey(url) === key) matches.add(url);
  }
  return matches.size === 1 ? [...matches][0] : null;
}
