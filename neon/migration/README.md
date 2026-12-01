# Move an existing workspace to Neon

## From local SQLite

Run the import from the project directory. It takes a read-only snapshot of the selected SQLite file. It transfers all of its websites to the Google administrator you specify. Pause local edits for the final import.

1. Check the source inventory. The default file is `.local/workspace.sqlite`. Add `--file /path/to/workspace.sqlite` to select a backup. This command runs offline and counts the images that will need uploading.

   ```sh
   npm run db:import-local -- --owner you@example.com
   ```

2. Run `npm run db:setup` on the destination Neon database and add your Google email to the administrator allowlist as described in the project README. Use the schema owner's direct connection in `DATABASE_URL_UNPOOLED` for the import. Configure Cloudinary when the inventory reports local uploads.
3. Import the snapshot. Site IDs, posts, drafts, categories, themes, feedback, votes and media-library entries transfer together. Local uploads get Cloudinary delivery URLs in the site settings and content. Bundled artwork keeps its path, so deploy the project’s `public` directory with the site.

   ```sh
   npm run db:import-local -- --owner you@example.com --apply
   ```

4. Sign in as that administrator and check the imported sites and image library. The importer copies each hostname and DNS target as a pending claim. Publish the new TXT value from **Custom domain** and run **Check DNS** to activate each hostname.

The database import commits once. If an upload or database check fails, retry with the same source, destination and administrator. Cloudinary keeps completed uploads under stable IDs. On a retry the importer compares the bytes of an existing upload before using it. An unrelated image at that public ID stops the import. [Cloudinary duplicate upload behavior](https://cloudinary.com/documentation/upload_images#avoiding_duplicate_uploads)

### Add local websites alongside existing websites

The default import requires an empty content database. For an additive import, run the following command with the destination connection configured. This opens a read-only transaction and prints each source website's planned ID and slug. Add `--file /path/to/snapshot.sqlite` to use a saved snapshot.

```sh
npm run db:import-local -- --owner you@example.com --merge
```

Review the plan, then run the same command with `--apply` to commit. Existing websites keep their IDs, slugs and content. When a source website would collide, its imported copy gets a free ID or slug ending in `-local`, `-local-2`, and so forth. Entry and library IDs are scoped to websites and keep their original values. The importer regenerates a conflicting feedback ID and transfers domain configurations as pending DNS claims.

Every successful merge stores a receipt for each source website under the selected owner. Replaying that snapshot skips those websites even if someone has since edited the hosted copies. A changed source snapshot for an already imported website stops with an error so the operator can reconcile the edits. A merge copies data once. To see subsequent edits in both studios, set the local server's `DATABASE_URL` to the same pooled runtime connection as production and keep its local `APP_ORIGIN`.

## From an existing Supabase installation

These scripts transfer a studio using the bundled Supabase schema to a fresh Neon database. IDs, website revisions, drafts, published entries, image receipts, domain records, feedback, votes and the Google administrator allowlist travel together. The deployment must continue using the same Cloudinary account for its existing images.

1. Back up the source and pause editor changes, domain checks, public submissions and votes for the final cutover. Create an empty Neon branch and apply the schema files listed in the project README. Run the import before adding administrators or signing in. Use direct PostgreSQL connections for the export and import. The source connection needs read access to the studio tables, Google identities and users. The destination connection must own the target tables.
2. Configure libpq connection services called `studio_old` and `studio_new` in your PostgreSQL client configuration. Use TLS and keep passwords in a protected password file. From the **root of this repository**, export to a private temporary directory and then import. Run each command after the preceding command succeeds.

   ```sh
   migration_files="$PWD/neon/migration"
   umask 077
   export_dir=$(mktemp -d)
   cd "$export_dir"
   psql -X "service=studio_old" -f "$migration_files/export-supabase.sql"
   psql -X "service=studio_new" -f "$migration_files/import-neon.sql"
   ```

3. Compare source and destination counts for each exported table. Review `select id,email,enabled from private.studio_admins` on Neon. An existing owner whose Google identity could not be verified, or whose allowlist entry was removed, is imported disabled. Deleted and currently banned source accounts are also imported disabled when present in the export. The original owner UUID stays associated with the content. For a preauthorized address with no associated content or verified identity, the Neon login follows the first-sign-in rules in the project README.
4. Configure the application's Neon connection and Google OAuth credentials. Sign in again and verify a site's draft, public article, media, and domain in the target workspace. Direct traffic to the new deployment after verification. The old source stays available for rollback. Protect or remove the local export after verification as it contains private account, reader and domain data.

The export uses one PostgreSQL snapshot. The import checks that the target is empty and rolls back all changes if a file, identity, constraint or media reference check fails. Retry a failed export in a fresh temporary directory. On an older installation missing studio tables, upgrade a restored source backup to the bundled legacy schema before exporting.
