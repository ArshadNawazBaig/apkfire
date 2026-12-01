-- Apply with npm run db:setup -- --grant-runtime in a dedicated ArcadePress database.
-- The operator creates the basic LOGIN role and sets its password separately.
begin;
-- A login created with a provider's admin defaults might already have broader powers.
do $$
begin
  if not exists (select 1 from pg_roles where rolname='arcadepress_app' and rolcanlogin) then
    raise exception 'Create the basic arcadepress_app LOGIN role before granting runtime access.';
  end if;
  if exists (
    select 1 from pg_roles r where (r.rolsuper or r.rolcreaterole or r.rolcreatedb or r.rolbypassrls)
      and pg_has_role('arcadepress_app', r.oid, 'MEMBER')
  ) or has_database_privilege('arcadepress_app', current_database(), 'CREATE')
    or has_table_privilege('arcadepress_app', 'private.studio_admins', 'INSERT,DELETE')
    or has_column_privilege('arcadepress_app', 'private.studio_admins', 'enabled', 'UPDATE')
    or has_column_privilege('arcadepress_app', 'private.studio_admins', 'is_super_admin', 'UPDATE') then
    raise exception 'Use a basic login without administrator, database owner or allowlist management privileges.';
  end if;
end;
$$;
revoke create on schema public from public;
grant usage on schema public, private to arcadepress_app;
grant select on private.studio_admins to arcadepress_app;
grant update (google_sub, name) on private.studio_admins to arcadepress_app;
grant execute on function private.studio_admin_access(text,text,text) to arcadepress_app;
grant select, insert, delete on private.studio_sessions to arcadepress_app;
grant select, insert, delete on public.studio_sites, public.studio_entries,
  public.studio_media, public.studio_domains to arcadepress_app;
grant update (payload, catalog_revision) on public.studio_sites to arcadepress_app;
grant update (payload) on public.studio_entries to arcadepress_app;
grant update (payload, deleting) on public.studio_media to arcadepress_app;
grant update (id, hostname, record_type, record_value, token, revision, verified_at, checked_at, setup_options)
  on public.studio_domains to arcadepress_app;
grant select, insert, update (status) on public.studio_feedback to arcadepress_app;
grant select, insert, update (stars) on private.studio_votes to arcadepress_app;
grant select, insert, delete on private.studio_vote_activity to arcadepress_app;
grant usage on sequence public.studio_catalog_revision_seq to arcadepress_app;
grant execute on function public.studio_entry_images(jsonb), public.studio_theme_images(jsonb),
  public.studio_entry_card(jsonb), public.studio_entry_routes(jsonb),
  private.studio_public_comments(text,text),
  private.studio_submit_feedback(text,text,text,text,text,text,text,boolean),
  private.studio_ratable(text,text), private.studio_vote_totals(text,text),
  private.studio_vote(text,text,text,integer) to arcadepress_app;
commit;
