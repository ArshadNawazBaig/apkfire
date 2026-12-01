-- Server-side reader queries. All writes check publication and serialize the per-site quota.
begin;

create or replace function private.studio_public_comments(target_site text,target_entry text)
returns table (id uuid,name text,message text,created_at timestamptz)
language sql stable set search_path='' as $$
  select f.id,f.name,f.message,f.created_at from public.studio_feedback f
    join public.studio_entries e on (e.site_id,e.id)=(f.site_id,f.entry_id)
    join public.studio_sites s on s.id=f.site_id
    where f.site_id=target_site and f.entry_id=target_entry and e.status='published'
      and coalesce(public.studio_theme_options(s.payload)->>'comments','native')='native'
      and f.kind='comment' and f.status='approved'
    order by f.created_at desc,f.id limit 50;
$$;

create or replace function private.studio_submit_feedback(
  target_site text,target_entry text,reader_kind text,reader_name text,
  reader_email text,reader_message text,reader_fingerprint text,captcha_verified boolean
) returns void language plpgsql set search_path='' as $$
declare options jsonb; saved_email text := ''; total int; by_reader int;
begin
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
  if reader_kind='report' and options#>>'{publishing,recaptchaReports}'='true' and captcha_verified is not true
    then raise exception 'Verification required' using errcode='SF005'; end if;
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

create or replace function private.studio_ratable(target_site text, target_entry text)
returns boolean language sql stable set search_path='' as $$
  select exists(select 1 from public.studio_entries e join public.studio_sites s on s.id=e.site_id
    where e.site_id=target_site and e.id=target_entry and e.status='published'
      and e.card->>'type'='post' and e.card->>'postKind'='app' and e.card ? 'game'
      and coalesce(public.studio_theme_options(s.payload)->>'showStars','true')='true');
$$;

create or replace function private.studio_vote_totals(target_site text,target_entry text)
returns jsonb language sql stable set search_path='' as $$
  select jsonb_build_object('points',coalesce(sum(v.stars),0),'votes',count(*))
    from private.studio_votes v where v.site_id=target_site and v.entry_id=target_entry
      and private.studio_ratable(target_site,target_entry);
$$;

-- New votes already carry their submission timestamp. Keep a short-lived record
-- for revisions too, so all accepted rating requests share the rolling quota.
create table if not exists private.studio_vote_activity (
  site_id text not null references public.studio_sites(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists studio_vote_activity_site_date on private.studio_vote_activity(site_id,created_at);
revoke all on private.studio_vote_activity from public;

create or replace function private.studio_vote(target_site text,target_entry text,reader_key text,reader_stars integer)
returns jsonb language plpgsql set search_path='' as $$
declare cutoff timestamptz := now() - interval '10 minutes';
begin
  if reader_stars is null or reader_stars not between 1 and 5 or reader_key is null or reader_key !~ '^[a-f0-9]{64}$'
    then raise exception 'Invalid vote' using errcode='SF003'; end if;
  perform pg_advisory_xact_lock(hashtext(target_site));
  if not private.studio_ratable(target_site,target_entry)
    then raise exception 'App unavailable' using errcode='SF001'; end if;
  delete from private.studio_vote_activity a where a.site_id=target_site and a.created_at<cutoff;
  if (select count(*) from private.studio_votes v where v.site_id=target_site and v.created_at>=cutoff)
     + (select count(*) from private.studio_vote_activity a where a.site_id=target_site) >= 200
    then raise exception 'Too many votes' using errcode='SF004'; end if;
  update private.studio_votes v set stars=reader_stars
    where v.site_id=target_site and v.entry_id=target_entry and v.reader_key=$3;
  if found then
    insert into private.studio_vote_activity(site_id) values (target_site);
  else
    insert into private.studio_votes(site_id,entry_id,reader_key,stars)
      values(target_site,target_entry,reader_key,reader_stars);
  end if;
  return private.studio_vote_totals(target_site,target_entry);
end;
$$;

revoke all on function private.studio_public_comments(text,text),
  private.studio_submit_feedback(text,text,text,text,text,text,text,boolean),
  private.studio_ratable(text,text), private.studio_vote_totals(text,text),
  private.studio_vote(text,text,text,integer) from public;
commit;
