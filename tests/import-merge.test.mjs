import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import pg from "pg";

const exec = promisify(execFile);
const root = fileURLToPath(new URL("../", import.meta.url));
const roleEmail = "editor@example.test";

async function disposablePostgres(t, dir) {
  let bin;
  try {
    bin = (await exec("pg_config", ["--bindir"])).stdout.trim();
    await exec(join(bin, "initdb"), ["--version"]);
  } catch {
    t.skip("PostgreSQL server binaries are required for the migration integration test.");
    return;
  }
  if (process.getuid?.() === 0) {
    t.skip("initdb requires an unprivileged OS account.");
    return;
  }
  const portProbe = createServer();
  await new Promise((resolve, reject) => portProbe.once("error", reject).listen(0, "127.0.0.1", resolve));
  const port = portProbe.address().port;
  await new Promise((resolve) => portProbe.close(resolve));
  const data = join(dir, "pg");
  const pw = randomBytes(24).toString("hex");
  const pwFile = join(dir, "password");
  await writeFile(pwFile, pw + "\n", { mode: 0o600 });
  await exec(join(bin, "initdb"), ["-D", data, "-U", "fixture", "--encoding=UTF8", "--no-locale", "-A", "scram-sha-256", "--pwfile", pwFile, "--no-sync"]);
  await exec(join(bin, "pg_ctl"), ["-D", data, "-l", join(dir, "pg.log"), "-o", `-h 127.0.0.1 -p ${port} -c unix_socket_directories=''`, "-w", "start"]);
  const url = `postgresql://fixture:${pw}@127.0.0.1:${port}/postgres`;
  const db = new pg.Client({ connectionString: url });
  t.after(async () => {
    try { await db.end(); }
    finally { await exec(join(bin, "pg_ctl"), ["-D", data, "-m", "fast", "-w", "stop"]); }
  });
  await db.connect();
  for (const name of ["auth", "schema", "catalog", "feedback"])
    await db.query(await readFile(join(root, "neon", name + ".sql"), "utf8"));
  return { db, url };
}

function writeSource(path, sites, entries, media) {
  const sqlite = new DatabaseSync(path);
  try {
    sqlite.exec("CREATE TABLE IF NOT EXISTS state (id INTEGER PRIMARY KEY, value TEXT); CREATE TABLE IF NOT EXISTS images (id TEXT PRIMARY KEY, bytes BLOB)");
    sqlite.prepare("INSERT OR REPLACE INTO state VALUES(1, ?)").run(JSON.stringify({ sites, entries, media }));
  } finally { sqlite.close(); }
}

test("Cloudinary imports organize legacy references and unsaved drafts by website and record", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "arcadepress-folders-"));
  const server = await disposablePostgres(t, dir);
  t.after(() => rm(dir, { recursive: true, force: true }));
  if (!server) return;
  const { db, url } = server;
  await db.query("INSERT INTO private.studio_admins(email) VALUES($1)", [roleEmail]);
  const file = join(dir, "source.sqlite");
  const site = { id: "web", slug: "a-library", name: "A Library" };
  const entry = { id: "record-1", siteId: site.id, type: "post", title: "Guide", slug: "guide", status: "published", blocks: [], coverImage: "/api/images/cover" };
  const media = ["cover", "loose", "unsaved"].map(id => ({
    id, siteId: site.id, url: "/api/images/" + id, name: id + ".webp",
  }));
  media[2].uploadContext = { kind: "entry", entryType: "page", entryId: "draft-1", section: "content" };
  writeSource(file, [site], [entry], media);
  const sqlite = new DatabaseSync(file);
  try {
    for (const { id } of media) sqlite.prepare("INSERT INTO images VALUES (?,?)").run(id, Buffer.from("fixture"));
  } finally { sqlite.close(); }
  const stub = join(dir, "provider.mjs");
  const receipts = join(dir, "receipts.jsonl");
  await writeFile(stub, `
    import { appendFileSync } from "node:fs";
    globalThis.fetch = async (url, { body }) => {
      if (url !== "https://api.cloudinary.com/v1_1/testing/image/upload") throw new Error("Unexpected request");
      const public_id = body.get("public_id");
      appendFileSync(process.env.RECEIPTS, JSON.stringify([public_id, body.get("asset_folder")]) + "\\n");
      return Response.json({ public_id, secure_url: "https://res.cloudinary.com/testing/image/upload/v1/" + public_id + ".webp" });
    };
  `);
  await exec(process.execPath, ["--experimental-strip-types", "--import", stub, join(root, "scripts/import-local.mjs"), "--owner", roleEmail, "--file", file, "--apply"], {
    cwd: dir, env: {
      PATH: process.env.PATH, DATABASE_URL_UNPOOLED: url, CLOUDINARY_CLOUD_NAME: "testing", CLOUDINARY_API_KEY: "test",
      CLOUDINARY_API_SECRET: "test", CLOUDINARY_ASSET_FOLDER: "ArcadePress", RECEIPTS: receipts,
    },
  });
  const uploads = (await readFile(receipts, "utf8")).trim().split("\n").map(line => JSON.parse(line));
  assert.deepEqual(uploads.map(([, folder]) => folder), [
    "ArcadePress/A Library/posts/record-1/cover", "ArcadePress/A Library/media", "ArcadePress/A Library/pages/draft-1/content",
  ]);
  for (const [id] of uploads) {
    assert(id.startsWith("ArcadePress/"));
    assert.equal((await db.query("SELECT count(*)::int AS n FROM studio_media WHERE cloud_id=$1", [id])).rows[0].n, 1);
  }
});

test("Neon upgrades existing media and checks references in both Cloudinary namespaces", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "arcadepress-media-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await t.test("isolated PostgreSQL destination", async (t) => {
    const server = await disposablePostgres(t, dir);
    if (!server) return;
    const { db } = server;
    // Recreate the earlier inline constraint, including PostgreSQL's generated name.
    await db.query(`ALTER TABLE studio_media DROP CONSTRAINT studio_media_cloud_id_path,
      ADD CHECK (cloud_id = 'apkfire/' || owner_id::text || '/' || site_id || '/' || id)`);
    const owner = (await db.query("INSERT INTO private.studio_admins(email) VALUES($1) RETURNING id", [roleEmail])).rows[0].id;
    const siteId = "photos";
    await db.query("INSERT INTO studio_sites(id, owner_id, payload) VALUES($1,$2,$3)", [siteId, owner, { id: siteId, slug: siteId }]);

    const publicId = (prefix, id) => [prefix, owner, siteId, id].join("/");
    const imageUrl = (cloudId) => `https://res.cloudinary.com/test/image/upload/v1/${cloudId}.webp`;
    const addMedia = (id, cloudId) => db.query("INSERT INTO studio_media(id,owner_id,site_id,payload,cloud_id) VALUES($1,$2,$3,$4,$5)",
      [id, owner, siteId, { id, siteId, url: imageUrl(cloudId) }, cloudId]);
    const addEntry = (id, cloudId) => db.query("INSERT INTO studio_entries(id,owner_id,site_id,payload) VALUES($1,$2,$3,$4)",
      [id, owner, siteId, { id, siteId, slug: id, type: "post", status: "draft", blocks: [], coverImage: imageUrl(cloudId) }]);
    const legacyId = publicId("apkfire", "old");
    const newId = publicId("ArcadePress", "new");
    await addMedia("old", legacyId);
    await assert.rejects(addMedia("new", newId), { code: "23514" });

    const schema = await readFile(join(root, "neon", "schema.sql"), "utf8");
    await db.query(schema);
    await db.query(schema);
    await addMedia("new", newId);
    await addEntry("legacy", legacyId);
    await addEntry("current", newId);
    for (const prefix of ["apkfire", "ArcadePress"]) {
      await assert.rejects(addEntry("missing", publicId(prefix, "missing")), { code: "23503" });
      await assert.rejects(addMedia("wrong-site", [prefix, owner, "other-site", "wrong-site"].join("/")), { code: "23514" });
    }
    await addMedia("bundled", null);
    const saved = await db.query("SELECT cloud_id FROM studio_media WHERE id='old'");
    assert.equal(saved.rows[0].cloud_id, legacyId);
  });
});

test("an additive local import preserves online data and is atomic and repeatable", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "apkfire-import-"));
  // after hooks run in registration order, so keep the cluster inside its own subtest.
  t.after(() => rm(dir, { recursive: true, force: true }));
  await t.test("isolated PostgreSQL destination", async (t) => {
    const server = await disposablePostgres(t, dir);
    if (!server) return;
    const { db, url } = server;
    const source = join(dir, "fixture.sqlite");
    const run = (...flags) => exec(process.execPath, ["--experimental-strip-types", join(root, "scripts/import-local.mjs"), "--owner", roleEmail, "--file", source, ...flags], {
      cwd: dir,
      env: { PATH: process.env.PATH, DATABASE_URL_UNPOOLED: url },
    });
    const owner = (await db.query("INSERT INTO private.studio_admins(email) VALUES($1) RETURNING id", [roleEmail])).rows[0].id;
    const live = { id: "online", slug: "live", name: "Live website" };
    const entryFor = (siteId, title) => ({ siteId, id: "post-one", type: "post", title, slug: "intro", blocks: [], status: "published" });
    await db.query("INSERT INTO studio_sites(id, owner_id, payload) VALUES($1,$2,$3)", [live.id, owner, live]);
    await db.query("INSERT INTO studio_entries(id, site_id, owner_id, payload) VALUES($1,$2,$3,$4)", ["post-one", live.id, owner, entryFor(live.id, "Already published")]);
    const sites = [
      { id: "studio", slug: "studio", name: "Local studio" },
      {
        id: "online", slug: "live", name: "Local namesake",
        theme: { appyn: { menus: { footer: [{ url: "/sites/live/intro", label: "A local link" }] } } },
      },
    ];
    const entries = sites.map((site) => entryFor(site.id, site.name + " post"));
    const media = sites.map((site) => ({ siteId: site.id, id: "shared-art", url: "/artwork/example.webp", name: site.name }));
    writeSource(source, sites, entries, media);
    const feedbackId = "10000000-0000-4000-8000-000000000001";
    const hash = "0".repeat(64);
    await db.query(`INSERT INTO studio_feedback(id,site_id,entry_id,kind,name,message,status,fingerprint)
      VALUES($1,$2,'post-one','comment','Jane','Original online comment','approved',$3)`, [feedbackId, live.id, hash]);
    const sqlite = new DatabaseSync(source);
    try {
      sqlite.exec(`CREATE TABLE reader_feedback(id,site_id,entry_id,kind,name,email,message,status,fingerprint,created_at);
        CREATE TABLE reader_votes(site_id,entry_id,reader_key,stars,created_at);
        CREATE TABLE site_domains(site_id,hostname,record_type,record_value,verified_at)`);
      sqlite.prepare("INSERT INTO reader_feedback VALUES(?,?,'post-one','comment','Sam','','Local comment','approved',?,?)")
        .run(feedbackId, live.id, hash, "2024-03-09T16:00:00.000Z");
      sqlite.prepare("INSERT INTO reader_votes VALUES(?,'post-one',?,4,1710000000000)").run(live.id, hash);
      sqlite.prepare("INSERT INTO site_domains VALUES(?,'games.example.test','CNAME','cms.example.test','2024-03-09T16:00:00.000Z')").run(live.id);
    } finally { sqlite.close(); }
    const snapshot = async () => {
      const rows = {};
      for (const table of ["studio_sites", "studio_entries", "studio_media"]) {
        rows[table] = (await db.query(`SELECT * FROM ${table} ORDER BY owner_id, id, payload->>'siteId'`)).rows;
      }
      rows.feedback = (await db.query("SELECT * FROM studio_feedback ORDER BY id")).rows;
      rows.votes = (await db.query("SELECT * FROM private.studio_votes ORDER BY site_id,entry_id,reader_key")).rows;
      rows.domains = (await db.query("SELECT * FROM studio_domains ORDER BY site_id")).rows;
      return rows;
    };
    const before = await snapshot();
    const privateTables = async () => (await db.query("SELECT tablename FROM pg_tables WHERE schemaname='private' ORDER BY tablename")).rows;
    const tables = await privateTables();
    await run("--merge");
    assert.deepEqual(await snapshot(), before);
    assert.deepEqual(await privateTables(), tables);
    await assert.rejects(run("--apply"), (e) => /empty/i.test(e.stderr));
    assert.deepEqual(await snapshot(), before);

    writeSource(source, sites, [...entries, { ...entries[0], id: "another-post" }], media);
    await assert.rejects(run("--merge", "--apply"));
    assert.deepEqual(await snapshot(), before);
    writeSource(source, sites, entries, media);
    await Promise.all([run("--merge", "--apply"), run("--merge", "--apply")]);
    const after = await snapshot();
    assert.equal(after.studio_sites.length, 3);
    assert.equal(after.studio_entries.length, 3);
    assert.equal(after.studio_media.length, 2);
    assert.deepEqual(after.studio_sites.find((s) => s.id === live.id), before.studio_sites[0]);
    assert.deepEqual(after.studio_entries.find((e) => e.site_id === live.id), before.studio_entries[0]);
    const copy = after.studio_sites.find((s) => s.slug === "live-local");
    assert.equal(copy.payload.theme.appyn.menus.footer[0].url, "/sites/live-local/intro");
    assert.equal(after.feedback.length, 2);
    assert.deepEqual(after.feedback.find((f) => f.id === feedbackId), before.feedback[0]);
    assert.equal(after.feedback.find((f) => f.message === "Local comment").site_id, copy.id);
    assert.deepEqual(after.votes.map((v) => [v.site_id, v.entry_id, v.stars]), [[copy.id, "post-one", 4]]);
    assert.deepEqual(after.domains.map((d) => [d.site_id, d.hostname, d.verified_at]), [[copy.id, "games.example.test", null]]);
    for (const site of sites) {
      const saved = after.studio_sites.find((item) => item.payload.name === site.name);
      assert.ok(saved);
      assert.equal(saved.payload.id, saved.id);
      assert.equal(saved.owner_id, owner);
      assert.equal(saved.slug, site.id === live.id ? "live-local" : site.slug);
      const entry = after.studio_entries.find((e) => e.site_id === saved.id);
      assert.equal(entry.payload.siteId, saved.id);
      assert.equal(entry.payload.title, site.name + " post");
      const image = after.studio_media.find((e) => e.site_id === saved.id);
      assert.equal(image.payload.siteId, saved.id);
      assert.equal(image.payload.id, "shared-art");
    }
    await db.query("UPDATE studio_sites SET payload=jsonb_set(payload,'{name}',to_jsonb('Edited online'::text)) WHERE id='studio'");
    const edited = await snapshot();
    const upgraded = new DatabaseSync(source);
    upgraded.exec("ALTER TABLE site_domains ADD COLUMN setup_options TEXT NOT NULL DEFAULT '{}'");
    upgraded.close();
    await run("--merge", "--apply");
    assert.deepEqual(await snapshot(), edited);
    writeSource(source, sites, [{ ...entries[0], title: "A later local edit" }, entries[1]], media);
    await assert.rejects(run("--merge", "--apply"));
    assert.deepEqual(await snapshot(), edited);

    const newSite = { id: "books", slug: "books", name: "Book reviews" };
    writeSource(source, [...sites, newSite], entries, media);
    const options = {
      additionalRecords: [{ type: "A", value: "192.0.2.2" }],
      redirect: { hostname: "www.books.example.com", recordType: "CNAME", recordValue: "cms.example.com" },
    };
    const sourceWithOptions = new DatabaseSync(source);
    sourceWithOptions.prepare(`INSERT INTO site_domains (site_id, hostname, record_type, record_value, setup_options)
      VALUES (?, 'books.example.com', 'A', '192.0.2.1', ?)`).run(newSite.id, JSON.stringify(options));
    sourceWithOptions.close();
    await run("--merge", "--apply");
    const imported = (await db.query("SELECT setup_options,verified_at FROM studio_domains WHERE site_id=$1", [newSite.id])).rows[0];
    assert.deepEqual(imported.setup_options, options);
    assert.equal(imported.verified_at, null);
  });
});
