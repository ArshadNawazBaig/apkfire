-- Apply neon/auth.sql first. Run with the schema owner role.

begin;

create table if not exists public.studio_sites (
  id text primary key check (id ~ '^[a-zA-Z0-9_-]{1,100}$'),
  owner_id uuid not null references private.studio_admins(id) on delete restrict,
  payload jsonb not null,
  slug text generated always as (payload->>'slug') stored not null unique,
  unique (owner_id,id),
  check (jsonb_typeof(payload) = 'object' and (payload->>'id') is not distinct from id),
  check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) <= 140)
);
create table if not exists public.studio_entries (
  id text not null check (id ~ '^[a-zA-Z0-9_-]{1,100}$'),
  owner_id uuid not null,
  site_id text not null,
  payload jsonb not null,
  status text generated always as (payload->>'status') stored not null check (status in ('draft','published')),
  slug text generated always as (payload->>'slug') stored not null,
  primary key (site_id,id),
  unique (site_id,slug),
  foreign key (owner_id,site_id) references public.studio_sites(owner_id,id) on delete cascade,
  check ((payload->>'id') is not distinct from id and (payload->>'siteId') is not distinct from site_id),
  check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) <= 140),
  check (payload->>'type' in ('page','post') and jsonb_typeof(payload->'blocks') = 'array')
);
create table if not exists public.studio_media (
  id text not null check (id ~ '^[a-zA-Z0-9_-]{1,100}$'),
  owner_id uuid not null,
  site_id text not null,
  payload jsonb not null,
  cloud_id text unique,
  deleting boolean not null default false,
  primary key (site_id,id),
  foreign key (owner_id,site_id) references public.studio_sites(owner_id,id) on delete cascade,
  check ((payload->>'id') is not distinct from id and (payload->>'siteId') is not distinct from site_id)
);

-- Bundled images imported from SQLite are served by Next.js and have no Cloudinary original.
alter table public.studio_media alter column cloud_id drop not null;

-- Accept both Cloudinary namespaces while enforcing ownership of each public ID.
do $media_namespace$
begin
  if not exists (select 1 from pg_constraint
    where conrelid = 'public.studio_media'::regclass and conname = 'studio_media_cloud_id_path') then
    alter table public.studio_media add constraint studio_media_cloud_id_path check (cloud_id in (
      'ArcadePress/' || owner_id::text || '/' || site_id || '/' || id,
      'apkfire/' || owner_id::text || '/' || site_id || '/' || id
    ));
  end if;
  if exists (select 1 from pg_constraint where conrelid = 'public.studio_media'::regclass
    and conname = 'studio_media_check1' and contype = 'c'
    and pg_get_expr(conbin, conrelid) like '%''apkfire/''%' and pg_get_expr(conbin, conrelid) like '%cloud_id%') then
    alter table public.studio_media drop constraint studio_media_check1;
  end if;
end;
$media_namespace$;

create index if not exists studio_entries_owner on public.studio_entries(owner_id,site_id);
create index if not exists studio_entries_published on public.studio_entries(site_id,status);
create index if not exists studio_media_owner on public.studio_media(owner_id,site_id);

-- A compare-and-save UPDATE checks the previous JSON revision atomically. The
-- trigger issues a fresh revision for every site write, including direct SQL.
create or replace function public.studio_site_revision() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
  new.payload := jsonb_set(new.payload,'{revision}',to_jsonb(gen_random_uuid()::text));
  return new;
end;
$$;

drop trigger if exists assign_site_revision on public.studio_sites;
create trigger assign_site_revision before insert or update of payload on public.studio_sites
  for each row execute function public.studio_site_revision();

-- Both reference checks and deletion guards share the same extractors.
create or replace function public.studio_entry_images(data jsonb) returns setof text
language sql immutable security invoker set search_path = '' as $$
  select data->>'coverImage'
  union all select b->>'url' from jsonb_array_elements(data->'blocks') b
  union all select shot->>'url' from jsonb_array_elements(data->'blocks') b
    cross join lateral jsonb_array_elements(b->'screenshots') shot
  union all select item->>'url' from jsonb_array_elements(data->'blocks') b
    cross join lateral jsonb_array_elements(b->'downloadContent') item
  union all select item->>'url' from jsonb_array_elements(data->'customBoxes') box
    cross join lateral jsonb_array_elements(box->'blocks') item;
$$;
-- Read older saved documents until the next site save writes the current key.
create or replace function public.studio_theme_options(data jsonb) returns jsonb
language sql immutable strict parallel safe security invoker as $$
  select coalesce(nullif(data#>'{theme,appfire}', 'null'::jsonb), data#>'{theme,appyn}');
$$;
-- Pure JSON access for triggers and readers, including existing runtime roles.
grant execute on function public.studio_theme_options(jsonb) to public;

create or replace function public.studio_theme_images(data jsonb) returns setof text
language sql immutable security invoker set search_path = '' as $$
  select images.url from public.studio_theme_options(data) as theme(options)
  cross join lateral (
    select options->>'logo'
    union all select options->>'footerLogo'
    union all select options->>'favicon'
    union all select jsonb_array_elements_text(options->'covers')
    union all select slot.value->>'desktop' from jsonb_each(options->'ads') slot
    union all select slot.value->>'mobile' from jsonb_each(options->'ads') slot
    union all select item->>'url' from jsonb_array_elements(options->'permanentBoxes') box
      cross join lateral jsonb_array_elements(box->'blocks') item
  ) as images(url);
$$;

-- Hold image locks until the owning write commits, so concurrent saves and
-- deletion cannot leave a site or game screenshot pointing at a removed file.
create or replace function public.studio_check_media_references() returns trigger
language plpgsql security invoker set search_path = '' as $$
declare reference_url text; in_removal boolean; target_site text; urls text[];
begin
  if tg_table_name = 'studio_sites' then
    target_site := new.id;
    urls := array(select public.studio_theme_images(new.payload));
  else
    target_site := new.site_id;
    urls := array(select public.studio_entry_images(new.payload));
  end if;
  for reference_url in
    select distinct image_url from unnest(urls) image_url
      where image_url like '/api/images/%'
      or image_url ~ '^https://res[.]cloudinary[.]com/[^/]+/image/upload/(v[0-9]+/)?(ArcadePress|apkfire)/[^/]+/[^/]+/[^/]+[.]webp$'
      order by image_url
  loop
    select deleting into in_removal from public.studio_media
      where owner_id = new.owner_id and site_id = target_site and payload->>'url' = reference_url for share;
    if not found or in_removal then
      raise exception 'Managed image is unavailable' using errcode = '23503';
    end if;
  end loop;
  return new;
end;
$$;

drop trigger if exists check_entry_images on public.studio_entries;
create trigger check_entry_images before insert or update of payload on public.studio_entries
  for each row execute function public.studio_check_media_references();
drop trigger if exists check_theme_images on public.studio_sites;
create trigger check_theme_images before insert or update of payload on public.studio_sites
  for each row execute function public.studio_check_media_references();


create table if not exists public.studio_feedback (
  id uuid primary key default gen_random_uuid(), site_id text not null, entry_id text not null,
  kind text not null check (kind in ('comment','report')), name text not null check (length(name)<=80),
  email text not null default '' check (length(email)<=254 and (kind='report' or email='')),
  message text not null check (length(trim(message)) between 1 and 2000),
  status text not null default 'pending' check (
    status in ('pending','dismissed') or (kind='comment' and status='approved') or (kind='report' and status='resolved')
  ), fingerprint text not null check (fingerprint ~ '^[a-f0-9]{64}$'),
  created_at timestamptz not null default now(),
  foreign key(site_id,entry_id) references public.studio_entries(site_id,id) on delete cascade
);
create index if not exists studio_feedback_site_date on public.studio_feedback(site_id,created_at desc);
create index if not exists studio_feedback_public on public.studio_feedback(site_id,entry_id,created_at desc) where kind='comment' and status='approved';

create table if not exists private.studio_votes (
  site_id text not null, entry_id text not null, reader_key text not null check (reader_key ~ '^[a-f0-9]{64}$'),
  stars smallint not null check (stars between 1 and 5), created_at timestamptz not null default now(),
  primary key(site_id,entry_id,reader_key),
  foreign key(site_id,entry_id) references public.studio_entries(site_id,id) on delete cascade
);
create index if not exists studio_vote_site_date on private.studio_votes(site_id,created_at);

create table if not exists public.studio_domains (
  site_id text primary key, owner_id uuid not null,
  id uuid not null unique default gen_random_uuid(), hostname text not null,
  record_type text not null check(record_type in ('A','AAAA','CNAME')),
  record_value text not null check(length(record_value)<=253),
  token text not null default left(replace(gen_random_uuid()::text || gen_random_uuid()::text,'-',''),48),
  revision uuid not null default gen_random_uuid(), checked_at timestamptz, verified_at timestamptz,
  foreign key(owner_id,site_id) references public.studio_sites(owner_id,id) on delete cascade,
  check(length(hostname)<=253 and hostname ~ '^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?[.])+[a-z]([a-z0-9-]{0,61}[a-z0-9])?$'),
  check(verified_at is null or record_value<>''),
  check(case
    when record_value='' then true
    when record_type='CNAME' then record_value ~ '^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?[.])+[a-z]([a-z0-9-]{0,61}[a-z0-9])?$'
    when record_type='A' then record_value ~ '^([0-9]{1,3}[.]){3}[0-9]{1,3}$' and family(record_value::inet)=4
    else position('/' in record_value)=0 and family(record_value::inet)=6 end)
);
alter table public.studio_domains add column if not exists setup_options jsonb not null default '{}'::jsonb
  check (jsonb_typeof(setup_options) = 'object');
create unique index if not exists studio_one_verified_host on public.studio_domains(hostname) where verified_at is not null;


revoke all on public.studio_sites, public.studio_entries, public.studio_media,
  public.studio_feedback, public.studio_domains, private.studio_votes from public;
revoke all on function public.studio_site_revision(), public.studio_entry_images(jsonb),
  public.studio_theme_images(jsonb), public.studio_check_media_references() from public;

commit;
