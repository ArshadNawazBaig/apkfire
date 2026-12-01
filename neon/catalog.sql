begin;

-- Compute public cards at write time so a catalog read never detoasts article bodies.
create or replace function public.studio_entry_card(doc jsonb) returns jsonb
language sql immutable strict parallel safe as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'id', doc->'id', 'siteId', doc->'siteId', 'type', doc->'type',
    'title', doc->'title', 'slug', doc->'slug', 'excerpt', doc->'excerpt',
    'status', doc->'status', 'category', doc->'category', 'coverImage', doc->'coverImage',
    'author', doc->'author', 'createdAt', doc->'createdAt', 'updatedAt', doc->'updatedAt',
    'publishedAt', doc->'publishedAt', 'tags', doc->'tags',
    'postKind', coalesce(doc->>'postKind', case when game is null then 'blog' else 'app' end),
    'featureImage', game#>'{screenshots,0,url}',
    'canonical', doc#>'{seo,canonical}',
    'game', case when game is not null then jsonb_build_object(
      'text', game->'text', 'version', game->'version', 'publisher', game->'publisher',
      'size', game->'size', 'rating', game->'rating', 'ratingCount', game->'ratingCount',
      'mod', game->'mod'
    ) end
  ))
  from (select jsonb_path_query_first(doc, '$.blocks[*] ? (@.type == "game")') as game) detail;
$$;

alter table public.studio_entries add column if not exists card jsonb
  generated always as (case when payload->>'status' = 'published'
    then public.studio_entry_card(payload) end) stored;

-- Sitemaps and short links consume only these routing fields. Raw destinations
-- stay server-side and are never part of the card sent to a browser.
create or replace function public.studio_entry_routes(doc jsonb) returns jsonb
language sql immutable strict parallel safe as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'noindex', doc#>'{seo,noindex}',
    'versions', (select jsonb_agg(jsonb_build_object('date', v->'date', 'version', v->'version'))
      from jsonb_array_elements(jsonb_path_query_first(doc, '$.blocks[*] ? (@.type == "game")')->'versions') v),
    'urls', (select jsonb_agg(distinct u)
      from jsonb_path_query(doc, '$.blocks[*] ? (@.type == "game")') game
      cross join lateral jsonb_path_query(
        coalesce(game->'downloads','[]') || coalesce(game->'versions','[]'), '$[*].url') u)
  ));
$$;
alter table public.studio_entries add column if not exists reader_routes jsonb
  generated always as (case when payload->>'status' = 'published'
    then public.studio_entry_routes(payload) end) stored;

-- Sequence values also distinguish deletion followed by recreation of the same site ID.
create sequence if not exists public.studio_catalog_revision_seq as bigint;
alter table public.studio_sites add column if not exists catalog_revision bigint
  not null default nextval('public.studio_catalog_revision_seq');

create or replace function public.studio_touch_catalog() returns trigger
language plpgsql as $$
begin
  if tg_op <> 'INSERT' and old.status = 'published' then
    update public.studio_sites set catalog_revision = nextval('public.studio_catalog_revision_seq')
      where id = old.site_id;
    if tg_op = 'DELETE' or new.site_id = old.site_id then return null; end if;
  end if;
  if tg_op <> 'DELETE' and new.status = 'published' then
    update public.studio_sites set catalog_revision = nextval('public.studio_catalog_revision_seq')
      where id = new.site_id;
  end if;
  return null;
end;
$$;
drop trigger if exists touch_studio_catalog on public.studio_entries;
create trigger touch_studio_catalog after insert or update or delete on public.studio_entries
  for each row execute function public.studio_touch_catalog();

revoke all on function public.studio_touch_catalog(), public.studio_entry_card(jsonb), public.studio_entry_routes(jsonb) from public;
revoke all on sequence public.studio_catalog_revision_seq from public;

commit;
