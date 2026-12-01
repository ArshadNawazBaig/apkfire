\set ON_ERROR_STOP on
-- Run from a private, empty local directory against the old studio database.
-- Only temporary views are created on the source.
create temporary view migration_owners as
  select u.id, lower(trim(u.email)) as email, i.identity_data->>'sub' as google_sub,
         coalesce(i.identity_data->>'name', '') as name,
         (a.email is not null and i.identity_data->>'sub' is not null
          and u.deleted_at is null and (u.banned_until is null or u.banned_until <= now())) as enabled
  from auth.users u
  left join private.studio_admins a on a.email=lower(trim(u.email))
  left join auth.identities i on i.user_id=u.id and i.provider='google'
       and u.email_confirmed_at is not null and i.identity_data->>'email_verified'='true'
       and lower(i.identity_data->>'email')=lower(u.email)
  where exists (select 1 from public.studio_sites s where s.owner_id=u.id)
     or (a.email is not null and (i.identity_data->>'sub' is not null
         or u.deleted_at is not null or u.banned_until > now()));
create temporary view migration_admins as
  select id,email,google_sub,name,enabled from migration_owners
  union all
  select gen_random_uuid(),a.email,null,'',true from private.studio_admins a
    where not exists (select 1 from migration_owners m where m.email=a.email);

begin isolation level repeatable read read only;
\copy (select id,email,google_sub,name,enabled from migration_admins) to 'admins.csv' with (format csv)
\copy (select id,owner_id,payload from public.studio_sites) to 'sites.csv' with (format csv)
\copy (select id,owner_id,site_id,payload,cloud_id,deleting from public.studio_media) to 'media.csv' with (format csv)
\copy (select id,owner_id,site_id,payload from public.studio_entries) to 'entries.csv' with (format csv)
\copy (select site_id,owner_id,id,hostname,record_type,record_value,token,revision,checked_at,verified_at from public.studio_domains) to 'domains.csv' with (format csv)
\copy (select id,site_id,entry_id,kind,name,email,message,status,fingerprint,created_at from public.studio_feedback) to 'feedback.csv' with (format csv)
\copy (select site_id,entry_id,reader_key,stars,created_at from private.studio_votes) to 'votes.csv' with (format csv)
commit;
