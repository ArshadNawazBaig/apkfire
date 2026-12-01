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
alter table private.studio_admins
  add column if not exists is_super_admin boolean not null default false;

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

-- The runtime can call this function, but cannot provision roles or write to
-- the allowlist directly. Check the caller's session again inside the transaction.
create or replace function private.studio_admin_access(session_hash text, action text, target_email text)
returns table(account_email text, account_name text, access_enabled boolean, super_admin boolean)
language plpgsql security definer set search_path = '' as $$
declare
  may_manage boolean;
begin
  select a.is_super_admin and nullif(a.google_sub, '') is not null into may_manage
  from private.studio_sessions s
  join private.studio_admins a on a.id = s.owner_id
  where s.token_hash = session_hash and s.expires_at > now() and a.enabled
  for share of a, s;
  if not found then
    raise exception using errcode = '28000', message = 'Sign in to the studio.';
  end if;
  if not may_manage then
    raise exception using errcode = '42501', message = 'Super admin access is required.';
  end if;

  if action is null or action not in ('list', 'approve', 'enable', 'disable') then
    raise exception using errcode = '22023', message = 'Invalid access action.';
  end if;
  if action <> 'list' then
    if target_email is null or length(target_email) > 320 or target_email <> lower(trim(target_email))
      or target_email !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' then
      raise exception using errcode = '22023', message = 'Invalid email address.';
    end if;
    if action = 'approve' then
      -- Retrying an approval must not re-enable a previously disabled account.
      insert into private.studio_admins(email) values (target_email)
      on conflict (email) do nothing;
    else
      update private.studio_admins a set enabled = (action = 'enable')
      where a.email = target_email and not a.is_super_admin;
      if not found then
        if exists (select 1 from private.studio_admins a where a.email = target_email) then
          raise exception using errcode = '42501', message = 'Super admin accounts are protected.';
        end if;
        raise exception using errcode = 'P0002', message = 'Account not found.';
      end if;
    end if;
  end if;
  return query
    select a.email, a.name, a.enabled, a.is_super_admin from private.studio_admins a
    order by a.is_super_admin desc, a.email;
end;
$$;
revoke all on function private.studio_admin_access(text,text,text) from public;
commit;
