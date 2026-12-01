begin;
create schema if not exists private;
revoke all on schema private from public;

-- Seed an email here before Google sign-in. Supply the former owner UUID when migrating.
create table if not exists private.studio_admins (
  id uuid primary key default gen_random_uuid(),
  email text not null unique check (email <> '' and email = lower(trim(email))),
  google_sub text unique,
  name text not null default '',
  enabled boolean not null default true
);

create table if not exists private.studio_sessions (
  token_hash text primary key check (token_hash ~ '^[a-f0-9]{64}$'),
  owner_id uuid not null references private.studio_admins(id) on delete cascade,
  expires_at timestamptz not null
);
create index if not exists studio_sessions_owner on private.studio_sessions(owner_id);
create index if not exists studio_sessions_expiry on private.studio_sessions(expires_at);
revoke all on private.studio_admins, private.studio_sessions from public;

create or replace function private.revoke_admin_sessions() returns trigger
language plpgsql set search_path = '' as $$
begin
  delete from private.studio_sessions where owner_id = old.id;
  return new;
end;
$$;
drop trigger if exists studio_revoke_admin_sessions on private.studio_admins;
create trigger studio_revoke_admin_sessions
after update of email, google_sub, enabled on private.studio_admins
for each row when (
  old.email is distinct from new.email or
  (old.google_sub is not null and old.google_sub is distinct from new.google_sub) or
  (old.enabled and not new.enabled)
) execute function private.revoke_admin_sessions();
commit;
