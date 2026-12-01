begin;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
create table if not exists private.studio_admins (
  email text primary key check (email = lower(trim(email)))
);
revoke all on private.studio_admins from public, anon, authenticated;

-- Query the verified identity, so a user-editable profile field cannot grant access.
create or replace function public.studio_is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from auth.users u
    join private.studio_admins a on a.email = lower(u.email)
    join auth.identities i on i.user_id = u.id and i.provider = 'google'
    where u.id = (select auth.uid()) and u.email_confirmed_at is not null
      and lower(i.identity_data->>'email') = a.email
      and i.identity_data->>'email_verified' = 'true'
  );
$$;
revoke all on function public.studio_is_admin() from public, anon;
grant execute on function public.studio_is_admin() to authenticated;

create table if not exists public.studio_sites (
  id text primary key check (id ~ '^[a-zA-Z0-9_-]{1,100}$'),
  owner_id uuid not null references auth.users(id) on delete cascade,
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
  cloud_id text not null unique,
  deleting boolean not null default false,
  primary key (site_id,id),
  foreign key (owner_id,site_id) references public.studio_sites(owner_id,id) on delete cascade,
  check ((payload->>'id') is not distinct from id and (payload->>'siteId') is not distinct from site_id),
  check (cloud_id = 'apkfire/' || owner_id::text || '/' || site_id || '/' || id)
);

create index if not exists studio_entries_owner on public.studio_entries(owner_id,site_id);
create index if not exists studio_entries_published on public.studio_entries(site_id,status);
create index if not exists studio_media_owner on public.studio_media(owner_id,site_id);

alter table public.studio_sites enable row level security;
alter table public.studio_entries enable row level security;
alter table public.studio_media enable row level security;
revoke all on public.studio_sites, public.studio_entries, public.studio_media from public, anon, authenticated;
grant select (id,slug,payload) on public.studio_sites to anon;
grant select (id,site_id,status,payload) on public.studio_entries to anon;
grant select,insert,update,delete on public.studio_sites, public.studio_entries, public.studio_media to authenticated;

drop policy if exists visible_sites on public.studio_sites;
create policy visible_sites on public.studio_sites for select to anon, authenticated using (true);
drop policy if exists published_entries on public.studio_entries;
create policy published_entries on public.studio_entries for select to anon, authenticated using (status='published');

do $$
declare table_name text;
begin
  foreach table_name in array array['studio_sites','studio_entries','studio_media']
  loop
    execute format('drop policy if exists own_content on public.%I', table_name);
    execute format('create policy own_content on public.%I for all to authenticated using (owner_id = (select auth.uid()) and (select public.studio_is_admin())) with check (owner_id = (select auth.uid()) and (select public.studio_is_admin()))', table_name);
  end loop;
end;
$$;


-- A compare-and-save UPDATE checks the previous JSON revision atomically. The
-- trigger issues a fresh revision for every site write, including direct SQL.
create or replace function public.studio_site_revision() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
  new.payload := jsonb_set(new.payload,'{revision}',to_jsonb(gen_random_uuid()::text));
  return new;
end;
$$;
revoke all on function public.studio_site_revision() from public,anon,authenticated;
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
revoke all on function public.studio_theme_options(jsonb) from public, anon;
grant execute on function public.studio_theme_options(jsonb) to authenticated;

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
revoke all on function public.studio_entry_images(jsonb),public.studio_theme_images(jsonb) from public, anon;
grant execute on function public.studio_entry_images(jsonb),public.studio_theme_images(jsonb) to authenticated;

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
      or image_url ~ '^https://res[.]cloudinary[.]com/[^/]+/image/upload/(v[0-9]+/)?apkfire/[^/]+/[^/]+/[^/]+[.]webp$'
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
revoke all on function public.studio_check_media_references() from public, anon, authenticated;
drop trigger if exists check_entry_images on public.studio_entries;
create trigger check_entry_images before insert or update of payload on public.studio_entries
  for each row execute function public.studio_check_media_references();
drop trigger if exists check_theme_images on public.studio_sites;
create trigger check_theme_images before insert or update of payload on public.studio_sites
  for each row execute function public.studio_check_media_references();

create or replace function public.studio_mark_media_deleting(target_site text, target_id text) returns void
language plpgsql security invoker set search_path = '' as $$
declare asset_url text;
begin
  select payload->>'url' into strict asset_url from public.studio_media
    where site_id = target_site and id = target_id and owner_id = (select auth.uid()) for update;
  if exists (select 1 from public.studio_entries e where e.site_id = target_site
       and asset_url in (select public.studio_entry_images(e.payload)))
     or exists (select 1 from public.studio_sites s where s.id = target_site
       and asset_url in (select public.studio_theme_images(s.payload))) then raise exception 'Image is in use'; end if;
  update public.studio_media set deleting = true
    where site_id = target_site and id = target_id and owner_id = (select auth.uid());
end;
$$;
revoke all on function public.studio_mark_media_deleting(text,text) from public, anon;
grant execute on function public.studio_mark_media_deleting(text,text) to authenticated;


-- Reader submissions enter via a dedicated, narrowly authorized function. The
-- server key can submit feedback; it grants no database reads or moderation.
create table if not exists private.studio_feedback_guard (
  singleton boolean primary key default true check (singleton),
  secret text not null default replace(gen_random_uuid()::text || gen_random_uuid()::text,'-','')
);
insert into private.studio_feedback_guard(singleton) values(true) on conflict do nothing;
revoke all on private.studio_feedback_guard from public,anon,authenticated;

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
alter table public.studio_feedback enable row level security;
revoke all on public.studio_feedback from public,anon,authenticated;
grant select(id,site_id,entry_id,kind,name,email,message,status,created_at),update(status) on public.studio_feedback to authenticated;
drop policy if exists moderate_own_feedback on public.studio_feedback;
create policy moderate_own_feedback on public.studio_feedback for all to authenticated
  using ((select public.studio_is_admin()) and exists (select 1 from public.studio_sites s where s.id=site_id and s.owner_id=(select auth.uid())))
  with check ((select public.studio_is_admin()) and exists (select 1 from public.studio_sites s where s.id=site_id and s.owner_id=(select auth.uid())));

create or replace function public.studio_public_comments(target_site text,target_entry text)
returns table (id uuid,name text,message text,created_at timestamptz)
language sql stable security definer set search_path='' as $$
  select f.id,f.name,f.message,f.created_at from public.studio_feedback f
    join public.studio_entries e on (e.site_id,e.id)=(f.site_id,f.entry_id)
    join public.studio_sites s on s.id=f.site_id
    where f.site_id=target_site and f.entry_id=target_entry and e.status='published'
      and coalesce(public.studio_theme_options(s.payload)->>'comments','native')='native'
      and f.kind='comment' and f.status='approved'
    order by f.created_at desc,f.id limit 50;
$$;
revoke all on function public.studio_public_comments(text,text) from public;
grant execute on function public.studio_public_comments(text,text) to anon,authenticated;

create or replace function public.studio_submit_feedback(
  server_key text,target_site text,target_entry text,reader_kind text,reader_name text,
  reader_email text,reader_message text,reader_fingerprint text
) returns void language plpgsql security definer set search_path='' as $$
declare options jsonb; saved_email text := ''; total int; by_reader int;
begin
  if not exists(select 1 from private.studio_feedback_guard g where g.singleton and g.secret=server_key)
    then raise exception 'Unauthorized submission' using errcode='42501'; end if;
  if reader_kind is null or reader_kind not in ('comment','report') or reader_name is null or reader_message is null
       or length(reader_name)>80 or (reader_kind='comment' and trim(reader_name)='')
       or length(trim(reader_message)) not between 1 and 2000 or reader_fingerprint is null or reader_fingerprint !~ '^[a-f0-9]{64}$'
    then raise exception 'Invalid fields' using errcode='SF003'; end if;
  -- Serialize this site's quota check and insert to keep the cap effective across workers.
  select public.studio_theme_options(s.payload) into options from public.studio_sites s where s.id=target_site for update;
  if not found or not exists(select 1 from public.studio_entries e where e.site_id=target_site and e.id=target_entry and e.status='published')
    then raise exception 'Entry unavailable' using errcode='SF001'; end if;
  if (reader_kind='comment' and coalesce(options->>'comments','native')<>'native') or
     (reader_kind='report' and coalesce(options->>'reports','true')<>'true')
    then raise exception 'Form closed' using errcode='SF002'; end if;
  if reader_kind='report' and coalesce(options->>'reportEmail','false')='true' then
    if reader_email is null or length(reader_email)>254 or reader_email !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
      then raise exception 'Email required' using errcode='SF003'; end if;
    saved_email := reader_email;
  end if;
  select count(*),count(*) filter(where f.fingerprint=reader_fingerprint) into total,by_reader
    from public.studio_feedback f where f.site_id=target_site and f.created_at>=now()-interval '10 minutes';
  if total>=40 or by_reader>=3 then raise exception 'Too many requests' using errcode='SF004'; end if;
  insert into public.studio_feedback(site_id,entry_id,kind,name,email,message,fingerprint)
    values(target_site,target_entry,reader_kind,trim(reader_name),saved_email,trim(reader_message),reader_fingerprint);
end;
$$;
revoke all on function public.studio_submit_feedback(text,text,text,text,text,text,text,text) from public;
grant execute on function public.studio_submit_feedback(text,text,text,text,text,text,text,text) to anon;

create table if not exists private.studio_votes (
  site_id text not null, entry_id text not null, reader_key text not null check (reader_key ~ '^[a-f0-9]{64}$'),
  stars smallint not null check (stars between 1 and 5), created_at timestamptz not null default now(),
  primary key(site_id,entry_id,reader_key),
  foreign key(site_id,entry_id) references public.studio_entries(site_id,id) on delete cascade
);
create index if not exists studio_vote_site_date on private.studio_votes(site_id,created_at);
revoke all on private.studio_votes from public, anon, authenticated;

create or replace function private.studio_ratable(target_site text, target_entry text)
returns boolean language sql stable set search_path='' as $$
  select exists(select 1 from public.studio_entries e join public.studio_sites s on s.id=e.site_id
    where e.site_id=target_site and e.id=target_entry and e.status='published'
      and e.payload->>'type'='post' and coalesce(e.payload->>'postKind','app')='app'
      and exists(select 1 from jsonb_array_elements(e.payload->'blocks') b where b->>'type'='game')
      and coalesce(public.studio_theme_options(s.payload)->>'showStars','true')='true');
$$;
revoke all on function private.studio_ratable(text,text) from public, anon, authenticated;

create or replace function public.studio_vote_totals(target_site text,target_entry text)
returns jsonb language sql stable security definer set search_path='' as $$
  select jsonb_build_object('points',coalesce(sum(v.stars),0),'votes',count(*))
    from private.studio_votes v where v.site_id=target_site and v.entry_id=target_entry
      and private.studio_ratable(target_site,target_entry);
$$;
revoke all on function public.studio_vote_totals(text,text) from public;
grant execute on function public.studio_vote_totals(text,text) to anon,authenticated;

create or replace function public.studio_vote(server_key text,target_site text,target_entry text,reader_key text,reader_stars integer)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
  if not exists(select 1 from private.studio_feedback_guard g where g.singleton and g.secret=server_key)
    then raise exception 'Unauthorized submission' using errcode='42501'; end if;
  if reader_stars is null or reader_stars not between 1 and 5 or reader_key is null or reader_key !~ '^[a-f0-9]{64}$'
    then raise exception 'Invalid vote' using errcode='SF003'; end if;
  perform pg_advisory_xact_lock(hashtext(target_site));
  if not private.studio_ratable(target_site,target_entry)
    then raise exception 'App unavailable' using errcode='SF001'; end if;
  if (select count(*) from private.studio_votes v where v.site_id=target_site and v.created_at>=now()-interval '10 minutes') >= 200
    then raise exception 'Too many votes' using errcode='SF004'; end if;
  insert into private.studio_votes(site_id,entry_id,reader_key,stars)
    values(target_site,target_entry,reader_key,reader_stars)
    on conflict on constraint studio_votes_pkey do update set stars=excluded.stars;
  return public.studio_vote_totals(target_site,target_entry);
end;
$$;
revoke all on function public.studio_vote(text,text,text,text,integer) from public;
grant execute on function public.studio_vote(text,text,text,text,integer) to anon;

-- Domain claims are separate from the publicly readable website payload.
-- A pending claim reserves no hostname; only a successful DNS check acquires it.
create table if not exists private.studio_domain_guard (
  singleton boolean primary key default true check(singleton),
  secret text not null default replace(gen_random_uuid()::text || gen_random_uuid()::text,'-','')
);
insert into private.studio_domain_guard(singleton) values(true) on conflict do nothing;
revoke all on private.studio_domain_guard from public,anon,authenticated;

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
create unique index if not exists studio_one_verified_host on public.studio_domains(hostname) where verified_at is not null;
alter table public.studio_domains enable row level security;
revoke all on public.studio_domains from public,anon,authenticated;
grant select,delete on public.studio_domains to authenticated;
drop policy if exists own_domain_settings on public.studio_domains;
create policy own_domain_settings on public.studio_domains for all to authenticated
  using (owner_id=(select auth.uid()) and (select public.studio_is_admin()))
  with check (owner_id=(select auth.uid()) and (select public.studio_is_admin()));

create or replace function public.studio_save_domain(
  target_site text,target_hostname text,target_type text,target_value text,expected_revision uuid
) returns jsonb language plpgsql security definer set search_path='' as $$
declare claim public.studio_domains; caller uuid := auth.uid();
begin
  -- The parent lock also serializes simultaneous first claims from two tabs.
  perform 1 from public.studio_sites where id=target_site and owner_id=caller and public.studio_is_admin() for update;
  if not found then raise exception 'Website unavailable' using errcode='SD404'; end if;
  select * into claim from public.studio_domains where site_id=target_site for update;
  if claim.revision is distinct from expected_revision then
    raise exception 'Stale configuration' using errcode='SD409';
  end if;
  if claim.site_id is null then
    insert into public.studio_domains(site_id,owner_id,hostname,record_type,record_value)
      values(target_site,caller,target_hostname,target_type,target_value) returning * into claim;
  elsif (claim.hostname,claim.record_type,claim.record_value) is distinct from (target_hostname,target_type,target_value) then
    update public.studio_domains set
      id=case when hostname=target_hostname then id else gen_random_uuid() end,
      token=case when hostname=target_hostname then token else left(replace(gen_random_uuid()::text || gen_random_uuid()::text,'-',''),48) end,
      hostname=target_hostname,record_type=target_type,record_value=target_value,
      verified_at=null,checked_at=null,revision=gen_random_uuid()
      where site_id=target_site returning * into claim;
  end if;
  return to_jsonb(claim);
end;
$$;
revoke all on function public.studio_save_domain(text,text,text,text,uuid) from public,anon,authenticated;
grant execute on function public.studio_save_domain(text,text,text,text,uuid) to authenticated;

create or replace function public.studio_finish_domain_check(
  server_key text,target_site text,target_id uuid,expected_revision uuid,dns_verified boolean
) returns jsonb language plpgsql security definer set search_path='' as $$
declare claim public.studio_domains;
begin
  if not exists(select 1 from private.studio_domain_guard where singleton and secret=server_key)
    then raise exception 'Server verification key required' using errcode='SD403'; end if;
  if not public.studio_is_admin() then raise exception 'Unauthorized account' using errcode='42501'; end if;
  update public.studio_domains set checked_at=now(),
    verified_at=case when dns_verified then coalesce(verified_at,now()) else null end, revision=gen_random_uuid()
    where owner_id=auth.uid() and site_id=target_site and id=target_id and revision=expected_revision
    returning * into claim;
  if not found then raise exception 'Stale configuration' using errcode='SD409'; end if;
  return to_jsonb(claim);
end;
$$;
revoke all on function public.studio_finish_domain_check(text,text,uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function public.studio_finish_domain_check(text,text,uuid,uuid,boolean) to authenticated;

create or replace function public.studio_live_domain(by_hostname text,by_site text)
returns jsonb language sql stable security definer set search_path='' as $$
  select jsonb_build_object('siteId',d.site_id,'hostname',d.hostname,'slug',s.slug)
    from public.studio_domains d join public.studio_sites s on d.site_id=s.id
    where d.verified_at is not null and
      ((by_site is null and d.hostname=by_hostname) or (by_hostname is null and d.site_id=by_site));
$$;
revoke all on function public.studio_live_domain(text,text) from public;
grant execute on function public.studio_live_domain(text,text) to anon,authenticated;

commit;
-- Grant your verified Google account access from the SQL editor:
-- insert into private.studio_admins(email) values ('you@example.com') on conflict do nothing;
