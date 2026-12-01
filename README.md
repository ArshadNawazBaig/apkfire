# ArcadePress Studio

A local-first Next.js publishing workspace for Android game websites. Each site has its own posts, pages, theme and media library. The sample workspace opens with APK Arcade and Pixel Journal.

## Run locally

Use Node.js **22.13 or later** and npm. From the project directory, run

```sh
npm ci
npm run dev
```

Open [the studio](http://localhost:3000/admin) or [the Appfire theme demo](http://localhost:3000/appfire). The development server binds to loopback. The initial samples, fonts and artwork are bundled with the project. Local editing, publishing and image uploads work without credentials.

Choose a website from the sidebar, or add one from **Websites**. Use **Posts** to publish app listings and blog articles, and **Pages** for evergreen content. Write and format posts and pages in one document. Use the toolbar for headings, lists, quotes, links and FAQs. Choose **Image** to upload a file or insert one from the selected site’s media library. **Save draft** keeps an entry in the studio. **Publish** makes the entry available at its local reader URL. In **Theme studio**, adjust typography, colors, layout and homepage copy, review the preview, then save.

To remove a site, open **Websites**, choose **Delete** on its card, then confirm **Delete website**. This removes that site's public pages, posts, theme settings, media library and reader feedback. Local uploads are deleted with the site. In connected mode, original files stay in your Cloudinary account.

## Theme and app listings

Under **Theme studio → General options → Texts**, use **Edit** to rename a built-in section or **Delete** to remove it from the selected site. **Restore section** brings back the saved title and placement settings. Use **Save changes** to publish your edits.

In **Theme studio → Sidebar**, choose **App posts** or **Blog posts** to edit that website’s post sidebar. You can reorder widgets, rename headings, limit lists, select categories or individual apps, and add text or a sidebar advertisement. Use **Live preview** to check the layout before saving. Removing every widget gives those posts the full content width.

**Appfire** is the default reader theme. Its Next.js components follow the ThemesPixel 2.0.18 reference layout. **Theme studio** controls the header and mobile navigation, homepage sections and cover images, card layouts, colors, sidebars, blog, footer, configurable image advertisements and the app detail page. The editable menus support nested header links, icons, and separate mobile and footer navigation. Theme settings are saved per site. The untouched local starter receives the expanded sample catalog once. A customized starter keeps its own catalog, and deleting a sample permanently removes it from that website. Existing starter values upgrade when loaded and previously customized values are preserved. [ThemesPixel panel reference](https://themespixel.net/docs/appyn/panel/)

On an app post, use **Game details** in the editor toolbar to enter a developer, version, minimum Android version, size, release notes, screenshots, official store URL, labeled download links and earlier versions. Choose which information appears, rearrange sections, configure download pages and timers, and preview different layouts from the **Single** and **Version history** panels. Add custom content boxes to an individual entry or configure permanent boxes for the site. Ad visibility can be overridden per entry. The **Download** button beneath the app icon jumps to **Download links**. To edit that section, open the app post, click **Edit details** on the game card, and expand **Download links**. Set **Live game website URL** to the game’s HTTPS webpage. The public button opens that address in a new tab and keeps the article open. If the redirect timer is enabled, it runs in the new tab. Use the rich editor below the settings to add notes, images or FAQs. File records are managed separately under **Catalog files**. Under **Theme studio → Single**, set the website button text, how long readers wait for the button to become available, and how long they wait after clicking it. Zero skips that timer. Each app can override the button text and the redirect timer in **Game details → Download links**. An existing app with only a store URL opens that listing.

The December 1, 2026 reference snapshot includes 212 distinct Android app or release entries, two editable blog posts and 886 bundled images, including 759 gallery images. The 451 latest positions across 16 pages preserve the demo’s repeated historical releases. Twenty-five category archives retain their source ordering. The catalog includes 121 Google Play package links. The PUBG MOBILE button opens the game’s official website. [Original ThemesPixel demo](https://demo.themespixel.net/appyn/) · [PUBG MOBILE official website](https://www.pubgmobile.com/en-US/home.shtml)

The top search box finds published apps shown in the current page’s main content. On a paginated list it searches the current page, including any additional rows the reader has loaded. The optional AMP reader uses the standard AMP runtime CDN. Google Analytics requires a measurement ID and a connected site. Banner slots accept images and optional links.

**Reference and coverage.** The local starter pairs the Appfire wordmark with the cover, featured artwork, category icons, 16-page catalog order, archive sections and advertising placements from the ThemesPixel 2.0.18 reference demo. All reader pages are rendered from editable components and local records. Explanatory prose is original. In **Websites → Add website**, select the demo starter to create an independent editable copy, or select an empty website to start with your own catalog. [Official demo](https://demo.themespixel.net/appyn/) · [Publisher’s post options](https://themespixel.net/docs/appyn/posts/)

Theme Studio groups its settings under **Appearance**, **Publishing** and **Management**. On smaller screens, the section menu appears beside the website selector. Choose **Live preview** and switch between desktop, tablet and mobile to see how an unsaved edit fits each layout. Use **Workspace** to return to the dashboard. **Content importer** reads a local catalog JSON file, WordPress WXR export or a public Google Play listing. Review the staged rows before applying an import. Existing posts update only under the selected duplicate rule and retain chosen fields. **MOD apps** has separate defaults. **External servers** resolves relative catalog filenames against a configured public HTTPS directory or URL template. **Shorteners** generates site-owned redirects for published catalog files. Remote binary upload, vendor-powered APK extraction, commercial shortener accounts and the publisher’s automatic update feed require external provider integrations. [Publisher’s panel documentation](https://themespixel.net/docs/appyn/panel/)

**General options** supports native moderated comments and connected-mode reCAPTCHA. Google reCAPTCHA v3 on reader reports requires `RECAPTCHA_V3_SITE_KEY` and `RECAPTCHA_V3_SECRET_KEY`. For v2 download handoffs, set `RECAPTCHA_V2_SITE_KEY` and `RECAPTCHA_V2_SECRET_KEY`. Register the public hostname with Google and enable each feature on its website. Verification checks the token and hostname on the server. Reports also require the expected action and a score of at least 0.5. The v2 step applies to saved download and release links. The files remain under their external hosts’ access policies. Local mode runs without Google verification. Facebook retired its Comments plugin on February 10, 2026. The native inbox remains available. [Google verification](https://developers.google.com/recaptcha/docs/verify) · [Meta social plugins](https://developers.facebook.com/docs/plugins/)

The reference theme’s legacy Facebook integration, emailed reports, encrypted URLs and arbitrary HTML/JavaScript snippets differ from the supported native options. The single-page editor can manage verified analytics IDs, image advertisements, download addresses and moderated reader feedback.

## Reader comments and private reports

Use **Theme studio → General options** to turn native reader comments and reports on or off, choose whether reports require an email address and open the moderation inbox. Approve a comment to publish it, dismiss it to hide it again, or resolve a report. Only approved comments on published entries appear in the public feed. Reports and optional contact addresses stay in the owner’s moderation inbox. Each inbox page contains up to 30 messages, and the public feed shows the 50 most recent approved comments.

Readers can rate an app from one to five stars and revise their vote from the same browser. Reader votes are stored separately from the imported ratings. The displayed score and count combine both sources.

Local submissions and moderation work with the same SQLite database as the site. The submission form sets a short-lived HTTP-only browser cookie to help enforce limits. It allows three messages per reader and forty per website in a ten-minute interval. The database transaction applies the quota check and insert together.

In connected mode, the server submits feedback and votes through PostgreSQL functions. Moderation requires an approved administrator for the website.

## Storage and backups

Local mode creates `.local/workspace.sqlite` on first access. This SQLite database holds site settings, entries, moderation records, the media catalog and uploaded image bytes. Content writes use transactions. Concurrent edits to an entry, website settings or theme use revision checks. If a second tab tries to save a stale copy, the studio keeps its draft open and asks the author to reload the latest revision. The current tab can also recover unsaved editor text from session storage.

With SQLite's command-line tool installed, this command makes a consistent backup, including committed changes in the write-ahead log. Choose a new backup filename for each run.

```sh
sqlite3 .local/workspace.sqlite ".backup 'arcadepress-backup.sqlite'"
```

To restore, stop the server, move the existing `.local` directory to a backup location, create a fresh `.local` directory, and copy the chosen backup into it as `workspace.sqlite`. Restart the server. Keep your separately stored backups private. The bundled sample artwork lives under `public/games` and `public/artwork`.

## Google sign-in for the local studio

Set `APP_ORIGIN=http://localhost:3000`, `LOCAL_ADMIN_EMAIL` to your approved Gmail or Google Workspace address, and `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in `.env.local`. Leave `DATABASE_URL` empty to use your existing SQLite websites and media. In your Google web application's **Authorized redirect URIs**, add `http://localhost:3000/auth/callback` alongside any hosted callback. Restart the server and open the [local admin](http://localhost:3000/admin). The account menu includes **Sign out**. [Google OAuth client settings](https://console.cloud.google.com/auth/clients)

## Connect Neon and Google sign-in

All websites share one Neon Postgres database. Site IDs scope their entries, media, domains and feedback. With the connection variables empty, the studio uses SQLite. Switching modes selects a separate workspace. Local drafts and uploaded images stay in the local database.

To edit the same websites from localhost and Vercel, use a restricted pooled `DATABASE_URL` for the same Neon project, branch and database in both environments. Keep `APP_ORIGIN=http://localhost:3000` locally and the HTTPS studio origin in Vercel. Sign in separately in each browser origin with the same approved Google account. Edits made in either studio update the shared data immediately. Copy any SQLite content you want to keep online before switching.

1. Create a Neon project. Copy its pooled PostgreSQL connection string to the server-only `DATABASE_URL` in `.env.local`. Optionally set `DATABASE_URL_UNPOOLED` to the direct connection string for setup. [Neon connection guide](https://neon.com/docs/connect/connect-from-any-app)
2. From the project directory, run `npm run db:setup` with the database owner role. This applies the admin, workspace, public catalog and feedback schema. Keep the database credentials on the Next.js server.
3. To authorize a fresh Google administrator, run the following in Neon's SQL Editor using your lowercase Gmail or Google Workspace address.

   ```sql
   INSERT INTO private.studio_admins (email)
   VALUES ('you@example.com') ON CONFLICT (email) DO NOTHING;
   ```

   For a third-party email used with Google sign-in, also set `google_sub` to the verified Google subject. To revoke an admin's access while keeping their content, set `enabled = false` on that row.
4. Create a Google OAuth web application. In `.env.local`, set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` and `APP_ORIGIN`. Register the exact CMS callback, for example `https://studio.example.com/auth/callback`, as an authorized redirect URI. For local testing, `http://localhost:3000/auth/callback` is supported. [Google OpenID Connect](https://developers.google.com/identity/openid-connect/openid-connect)
5. Restart Next.js and select **Continue with Google**. The first sign-in to a new workspace opens an empty website list.

For production, use a dedicated database and a separate runtime login. In the Neon SQL Editor as the database owner, run `CREATE ROLE arcadepress_app LOGIN;`. Set a strong password for that role using `\password arcadepress_app` in an owner `psql` session. In your setup shell, set `DATABASE_URL_UNPOOLED` to the owner's direct connection and run `npm run db:setup -- --grant-runtime`. Give the Next.js process only the pooled `DATABASE_URL` for `arcadepress_app`. Keep the schema owner's credential in the migration environment. This setup removes public schema creation privileges in that database and grants the studio the specific permissions for publishing and sessions. [Neon role management](https://neon.com/docs/manage/roles)

To move existing local websites, preview the import with `npm run db:import-local -- --owner you@example.com`. After checking the preview and configuring the destination, add `--apply` to copy them into an empty Neon workspace. Existing deployments on Supabase have a separate import that preserves owner IDs and Google identities. [Workspace migration instructions](neon/migration/README.md)

### Manage approved accounts in the studio

After the intended super admin has signed in with Google once, run `npm run db:setup -- --super-admin you@example.com` with the schema owner's connection. Apply the current schema and runtime grants before running this command. It promotes the existing account and keeps its websites and Google identity in place.

Open **Workspace → User access** to approve a Google email or disable and restore its access. Each approved account manages its own websites in a separate workspace. Disabling access signs that user out and preserves their content. Restoring access lets them sign in again. The database operator assigns super admin privileges.

## Connect Cloudinary

Set `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY` and `CLOUDINARY_API_SECRET` in `.env.local` and restart the application. These credentials stay on the server. Connected uploads use signed Cloudinary requests. The database stores image metadata and the Cloudinary public ID, while Cloudinary stores the image itself. In local mode, image uploads always go to SQLite.

For a Cloudinary environment using dynamic folders, set `CLOUDINARY_ASSET_FOLDER=ArcadePress` and grant the project key the Manager role on that folder. Under each website’s folder, Media Library uploads go into `media`, theme uploads into `theme/<section>`, and editor uploads into `posts/<record-id>/<section>` or `pages/<record-id>/<section>`. For example, a post’s cover and screenshots share a record folder even after the title changes. Leave the variable empty for fixed folder mode. [Cloudinary folder modes](https://cloudinary.com/documentation/folder_modes)

The media library accepts JPEG, PNG and WebP files up to 8 MiB and 32 megapixels. The server checks the input, decodes it, applies orientation, strips embedded metadata, downsizes the longest edge to at most 2,400 pixels and stores WebP. An image in use by a page or post must be removed from that entry before deletion. Cloudinary's image delivery URLs are public. Keep private source material outside the publishing library. [Cloudinary signed requests](https://cloudinary.com/documentation/authentication_signatures)

## Connect a website domain

Open **Websites**, choose the domain icon on a website card, or open **Settings → Custom domain** for the active website. Each website can use one exact hostname. For example, three websites can use three different domains or subdomains on the same CMS deployment. The **Domain label** in the website editor is descriptive. Routing uses the separately verified custom domain.

1. In the deployment that will serve the websites, set `APP_ORIGIN` to the HTTPS address used for CMS administration. Complete the Neon setup above and restart the deployment.
2. Add the exact reader hostname to the deployment in your hosting dashboard. Enable HTTPS for it. For a self-hosted installation, configure the reverse proxy to terminate TLS, preserve the original HTTP `Host` for Next.js, and send the reader domains and CMS hostname to this application.
3. Under **Primary hostname**, enter your reader hostname and the target from your host. Choose **A** for IPv4, **AAAA** for IPv6, or **CNAME** for a hostname. When your host supplies multiple addresses, use **Add another address** for each additional A or AAAA record. You can also save the hostname first and add its target later.
4. To send visitors from a second hostname such as `www` to the primary one, enable the redirect hostname and enter its DNS target. Add both hostnames to your hosting project with HTTPS. Configure a permanent **308** redirect from the second hostname to the primary one, preserving the path and query string.
5. Save the settings. Copy the generated ownership **TXT** and each routing record into your DNS provider. The CMS shows full names. If your provider appends the zone, use the relative label or `@` for the zone root. For an apex CNAME, check whether the provider supports alias flattening.
6. Select **Check DNS** to see the result for each record. The CMS activates the primary hostname once its ownership and traffic records match. A redirect hostname has its own DNS result. Visit it over HTTPS to verify the redirect itself.

Keep the TXT record published for subsequent checks. Disconnecting the domain in the CMS removes its reader routing. Manage the corresponding DNS, certificates and redirects at your providers. Importing a local site into Neon carries its domain settings across and issues a fresh TXT challenge. Publish the new value and select **Check DNS** in the connected workspace.

## Public URLs and search

The CMS preview paths are `/sites/{site-slug}` and `/sites/{site-slug}/{entry-slug}`. A verified reader hostname serves its own homepage at `/`, entries at `/{entry-slug}`, and a site-specific `/sitemap.xml` and `/robots.txt`.

A game page reads one published entry by website and slug. PostgreSQL stores a separate summary for each published card. The reader reuses those summaries across requests and refreshes them when publishing, editing or removing an entry changes the site's catalog revision.

Each entry has an editable search title, description, canonical URL and indexing setting. Reader pages emit semantic HTML, summaries, article dates, author information, Open Graph and Twitter metadata, breadcrumbs and JSON-LD. Visible FAQ blocks supply matching question-and-answer markup for answer engines. Game details capture the publisher, version, Android requirements and official store URL when the editor supplies them. Source links can be included in the article itself.

`/sitemap.xml` lists site homepages, populated directory archives, and indexable, self-canonical published entries. It also includes eligible version-history URLs when version indexing is enabled. `/robots.txt` identifies the public reader surfaces. Draft URLs return 404. Search inclusion, AI citations and rankings depend on the external engines. A localhost site is accessible only on your machine.

## Security and deployment scope

- Local administration runs on loopback. Set `LOCAL_ADMIN_EMAIL` to require an approved Google session for private workspace reads and edits. Local APIs also check the request host and require a same-origin browser request for changes.
- Connected administration uses a server-validated Google identity, an enabled admin record and an HTTP-only session. Studio queries scope private data by owner. The reader fetches published content through the Next.js server using server-only database credentials.
- The editor saves typed content blocks. React escapes author text and the public renderer handles supported formatting and structured data. Uploads are bounded and re-encoded. Response headers restrict framing, object embedding and browser features.
- The production CMS uses the Vercel project `apkfire` and Neon. Its `APP_ORIGIN` is `https://apkfire.vercel.app`. Register `https://apkfire.vercel.app/auth/callback` on the Google OAuth web client. Store production credentials in Vercel’s Production environment and redeploy after changing them. The app uses the restricted `arcadepress_app` login. Use the Neon owner connection separately for schema upgrades.
- Local development uses SQLite with the provider variables empty. The Vercel upload and server bundles exclude local workspace data and environment files.

## Verify a change

Run `npm test` to build and exercise the production server against disposable SQLite data. The suite checks publishing, tenant isolation, revision conflicts, media uploads and conditional image requests.

```sh
npm run typecheck
npm run build
npm start
```

Stop the development server before starting the production build on the same port. In the browser, publish a test entry, open its public URL, inspect its metadata and sitemap entry, then move it back to draft and refresh its former URL. Switch websites to verify the content and library stay scoped. Upload a small image, update its alt text and reopen the studio to confirm persistence.

The source is organized by feature. `components/studio` contains the workspace shell, `components/content` the editor, `components/theme` the customizer and `components/public` the reader theme and structured metadata. The API lives under `app/api`. Shared types and storage adapters live in `lib`.

## Studio artwork

The overview banner uses [studio-handheld.webp](public/artwork/studio-handheld.webp), generated with the built-in ImageGen tool. Adjust its framing in `styles/studio.css`, under `.site-banner`. The demo game icons are publisher artwork from their store listings. The Minecraft and Stardew Valley directory banners use Microsoft Store and Steam artwork respectively.

<details>
<summary>Original handheld artwork prompt</summary>

Use case: stylized-concept. A premium editorial gaming magazine banner artwork, widescreen 3:1 horizontal landscape. Art directed photographic 3D macro of a vintage orange translucent plastic vertical handheld video game console, Game Boy-like, viewed from high above at a 3/4 angle, tilted clockwise 17 degrees. Console has a textured dark graphite cross-shaped D-pad, two round ivory face buttons and a dark glass screen with an orange pixel space invader sprite, subtle scratches and molded plastic details. Device floating in the RIGHT half of image, fully in frame, strong close-up, stylish crisp silhouette. Black to very dark warm charcoal background, burnt orange illuminated haze and half-tone print texture and very subtle perspective wireframe grid across rightmost 60%, small orange square pixel particles. Left half almost solid charcoal black (#19191d) with only a hint of dark texture so UI can overlay white text later. Beautiful strong rim lighting and orange glow, collectible retro technology industrial photography, daring diagonal composition, restrained and tactile. No wording, no logos, no letters, no border, no labels. Single object, no scenery.

</details>
