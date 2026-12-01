\set ON_ERROR_STOP on
begin;
lock table private.studio_admins, public.studio_sites in access exclusive mode;
do $$
begin
  if exists (select 1 from private.studio_admins) or exists (select 1 from public.studio_sites) then
    raise exception 'Choose an empty Neon workspace for this import.';
  end if;
end;
$$;

\copy private.studio_admins(id,email,google_sub,name,enabled) from 'admins.csv' with (format csv)

-- Stage the site documents so their media can be inserted before theme reference checks run.
create temporary table migration_sites(id text primary key, owner_id uuid not null, payload jsonb not null) on commit drop;
\copy migration_sites(id,owner_id,payload) from 'sites.csv' with (format csv)
-- Upgrade archived options in staging while preserving the source revision.
update migration_sites set payload =
  jsonb_set(payload #- '{theme,appyn}', '{theme,appfire}', public.studio_theme_options(payload))
  where payload->'theme' ? 'appyn' and public.studio_theme_options(payload) is not null;
alter table public.studio_sites disable trigger assign_site_revision;
insert into public.studio_sites (id,owner_id,payload)
  select id,owner_id,payload - 'theme' from migration_sites;
\copy public.studio_media(id,owner_id,site_id,payload,cloud_id,deleting) from 'media.csv' with (format csv)
update public.studio_sites s set payload=m.payload from migration_sites m where s.id=m.id;
alter table public.studio_sites enable trigger assign_site_revision;

\copy public.studio_entries(id,owner_id,site_id,payload) from 'entries.csv' with (format csv)
\copy public.studio_domains(site_id,owner_id,id,hostname,record_type,record_value,token,revision,checked_at,verified_at) from 'domains.csv' with (format csv)
\copy public.studio_feedback(id,site_id,entry_id,kind,name,email,message,status,fingerprint,created_at) from 'feedback.csv' with (format csv)
\copy private.studio_votes(site_id,entry_id,reader_key,stars,created_at) from 'votes.csv' with (format csv)
commit;
