import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { once } from "node:events";
import { access, cp, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import test from "node:test";
import sharp from "sharp";
import { disposablePostgres } from "./fixtures/postgres.mjs";

const project = fileURLToPath(new URL("../", import.meta.url));

// Run the built application in an isolated workspace and environment.
async function testServer(t, env = {}) {
  const dir = await mkdtemp(join(tmpdir(), "arcadepress-test-"));
  let server;
  t.after(async () => {
    try {
      if (server && server.exitCode === null && server.signalCode === null) {
        const exited = once(server, "exit");
        server.kill();
        await exited;
      }
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
  await access(join(project, ".next/BUILD_ID"));
  await cp(join(project, ".next"), join(dir, ".next"), {
    recursive: true,
    filter: (path) => !["cache", "dev", "turbopack"].includes(basename(path)),
  });
  for (const name of ["node_modules", "public"])
    await symlink(join(project, name), join(dir, name), "dir");
  await cp(join(project, "package.json"), join(dir, "package.json"));

  const socket = createServer();
  socket.listen(0, "127.0.0.1");
  await once(socket, "listening");
  const port = socket.address().port;
  await new Promise((resolve) => socket.close(resolve));
  const base = "http://127.0.0.1:" + port;
  server = spawn(
    process.execPath,
    [
      join(project, "node_modules/next/dist/bin/next"),
      "start",
      "-H",
      "127.0.0.1",
      "-p",
      String(port),
    ],
    {
      cwd: dir,
      env: {
        PATH: process.env.PATH,
        NODE_ENV: "production",
        NEXT_TELEMETRY_DISABLED: "1",
        APP_ORIGIN: base,
        ...env,
      },
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  let output = "";
  const capture = (data) => {
    output = (output + data.toString()).slice(-3000);
  };
  server.stdout.on("data", capture);
  server.stderr.on("data", capture);
  for (let attempt = 0; attempt < 120; attempt++) {
    if (server.exitCode !== null || server.signalCode) break;
    if (
      await fetch(base + "/icon.svg")
        .then((r) => r.ok)
        .catch(() => false)
    )
      return { base, dir };
    await delay(250);
  }
  throw new Error("The disposable studio did not start. " + output);
}

test("Google sign-in shows setup guidance when the OAuth client is missing", async (t) => {
  const { base } = await testServer(t, { DATABASE_URL: "postgresql://localhost:1/unused" });
  const alias = await fetch(base.replace("127.0.0.1", "localhost") + "/auth/google", { redirect: "manual" });
  assert.equal(alias.headers.get("location"), base + "/auth/google");
  for (const path of ["/auth/google", "/auth/callback"]) {
    const response = await fetch(base + path, { redirect: "manual" });
    assert.equal(response.status, 303);
    assert.equal(response.headers.get("location"), base + "/auth/problem?reason=credentials");
    assert.equal(response.headers.get("set-cookie"), null);
    assert.match(response.headers.get("cache-control"), /no-store/);
  }
  const response = await fetch(base + "/auth/problem?reason=credentials");
  assert.equal(response.status, 200);
  assert.match(await response.text(), /Google sign-in needs setup/);
});

test("a local Google admin with missing credentials stays signed out", async (t) => {
  const { base } = await testServer(t, { LOCAL_ADMIN_EMAIL: "editor@gmail.com" });
  const state = await (await fetch(base + "/api/workspace")).json();
  assert.equal(state.mode, "local");
  assert.equal(state.googleSignIn, true);
  assert.equal(state.user, null);
  assert.deepEqual(state.sites, []);
  const login = await fetch(base + "/auth/google", { redirect: "manual" });
  assert.equal(login.status, 303);
  assert.equal(login.headers.get("location"), base + "/auth/problem?reason=credentials");
  assert.equal((await fetch(base + "/api/domains")).status, 401);
});

test("super admins manage sign-in access while each administrator keeps a separate workspace", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "arcadepress-user-access-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await t.test("email approval, revocation and restoration with restricted runtime credentials", async (t) => {
    const server = await disposablePostgres(t, dir);
    if (!server) return;
    const { db, url } = server;
    const password = randomBytes(24).toString("hex");
    await db.query(`CREATE ROLE arcadepress_app LOGIN PASSWORD '${password}'`);
    await db.query(await readFile(join(project, "neon/runtime.sql"), "utf8"));
    const privileges = await db.query(`SELECT
      has_table_privilege('arcadepress_app', 'private.studio_admins', 'INSERT') AS can_add,
      has_column_privilege('arcadepress_app', 'private.studio_admins', 'enabled', 'UPDATE') AS can_enable,
      has_column_privilege('arcadepress_app', 'private.studio_admins', 'is_super_admin', 'UPDATE') AS can_promote`);
    assert.deepEqual(privileges.rows[0], { can_add: false, can_enable: false, can_promote: false });
    const runtime = new URL(url);
    runtime.username = "arcadepress_app";
    runtime.password = password;
    const { base } = await testServer(t, { DATABASE_URL: runtime.href });
    const manager = "owner@example.test";
    const member = "writer@gmail.com";
    const { rows: [owner] } = await db.query(
      "INSERT INTO private.studio_admins(email,name) VALUES($1,'Test owner') RETURNING id", [manager],
    );
    const promote = () => spawnSync(process.execPath, [join(project, "scripts/setup-neon.mjs"), "--super-admin", manager], {
      env: { DATABASE_URL_UNPOOLED: url }, encoding: "utf8", timeout: 10000,
    });
    assert.equal(promote().status, 1, "the owner must first verify their Google identity");
    await db.query("UPDATE private.studio_admins SET google_sub='fixture-owner' WHERE id=$1", [owner.id]);
    const promotion = promote();
    assert.equal(promotion.status, 0, promotion.stderr);
    async function session(ownerId) {
      const token = randomBytes(32).toString("base64url");
      await db.query("INSERT INTO private.studio_sessions VALUES($1,$2,now()+interval '1 hour')",
        [createHash("sha256").update(token).digest("hex"), ownerId]);
      return "arcadepress-session=" + token;
    }
    const ownerCookie = await session(owner.id);
    const users = (cookie = "") => fetch(base + "/api/admin-users", { headers: { Cookie: cookie } });
    const change = (cookie, action, email, origin = base) => fetch(base + "/api/admin-users", {
      method: "POST", headers: { Cookie: cookie, Origin: origin, "Content-Type": "application/json" },
      body: JSON.stringify({ action, email }),
    });
    const workspace = async (cookie) => (await fetch(base + "/api/workspace", { headers: { Cookie: cookie } })).json();

    assert.equal((await users()).status, 401);
    assert.equal((await change("", "approve", member)).status, 401);
    assert.equal((await change(ownerCookie, "approve", member, "https://other.example")).status, 403);
    assert.equal((await change(ownerCookie, "approve", "invalid")).status, 400);
    const initial = await users(ownerCookie);
    assert.equal(initial.status, 200);
    assert.match(initial.headers.get("cache-control"), /no-store/);
    assert.deepEqual((await initial.json()).users, [{ email: manager, name: "Test owner", enabled: true, isSuperAdmin: true }]);
    assert.equal((await workspace(ownerCookie)).user.isSuperAdmin, true);

    for (const response of await Promise.all([
      change(ownerCookie, "approve", "  " + member.toUpperCase() + "  "),
      change(ownerCookie, "approve", member),
    ])) assert.equal(response.status, 200);
    const approved = (await (await users(ownerCookie)).json()).users.filter((user) => user.email === member);
    assert.deepEqual(approved, [{ email: member, name: "", enabled: true, isSuperAdmin: false }]);
    const { rows: [writer] } = await db.query(
      "UPDATE private.studio_admins SET google_sub='fixture-writer' WHERE email=$1 RETURNING id", [member],
    );
    const writerCookie = await session(writer.id);
    assert.equal((await users(writerCookie)).status, 403);
    assert.equal((await change(writerCookie, "disable", manager)).status, 403);
    assert.equal((await change(ownerCookie, "disable", manager)).status, 403);

    const addSite = (id, ownerId) => db.query("INSERT INTO studio_sites(id,owner_id,payload) VALUES($1,$2,$3)",
      [id, ownerId, { id, slug: id, name: id, theme: {} }]);
    await addSite("owner-site", owner.id);
    const fresh = await workspace(writerCookie);
    assert.ok(!fresh.user.isSuperAdmin);
    assert.deepEqual(fresh.sites, []);
    await addSite("writer-site", writer.id);
    assert.deepEqual((await workspace(ownerCookie)).sites.map((site) => site.id), ["owner-site"]);
    assert.deepEqual((await workspace(writerCookie)).sites.map((site) => site.id), ["writer-site"]);

    assert.equal((await change(ownerCookie, "disable", member)).status, 200);
    const duplicate = await change(ownerCookie, "approve", member);
    assert.equal(duplicate.status, 200);
    assert.equal((await duplicate.json()).users.find((user) => user.email === member).enabled, false);
    assert.equal((await workspace(writerCookie)).user, null);
    assert.equal((await change(ownerCookie, "enable", member)).status, 200);
    assert.equal((await workspace(writerCookie)).user, null);
    const restored = await workspace(await session(writer.id));
    assert.equal(restored.user.email, member);
    assert.deepEqual(restored.sites.map((site) => site.id), ["writer-site"]);
  });
});

test("connected media deletion is site-scoped and retries Cloudinary before removing the record", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "arcadepress-delete-media-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await t.test("disposable CMS and PostgreSQL", async (t) => {
    const server = await disposablePostgres(t, dir);
    if (!server) return;
    const { db, url } = server;
    const log = join(dir, "destroy.jsonl");
    const reply = join(dir, "reply.json");
    await writeFile(log, "");
    await writeFile(reply, JSON.stringify({ status: 503, result: "error" }));
    const { base } = await testServer(t, {
      DATABASE_URL: url,
      CLOUDINARY_CLOUD_NAME: "testing", CLOUDINARY_API_KEY: "fixture", CLOUDINARY_API_SECRET: "fixture-secret",
      CLOUDINARY_TEST_LOG: log, CLOUDINARY_TEST_REPLY: reply,
      NODE_OPTIONS: "--import=" + new URL("./fixtures/cloudinary-delete.mjs", import.meta.url).href,
    });
    const token = randomBytes(32).toString("base64url");
    const owner = (await db.query("INSERT INTO private.studio_admins(email) VALUES('editor@example.test') RETURNING id")).rows[0].id;
    await db.query("INSERT INTO private.studio_sessions VALUES($1,$2,now()+interval '1 hour')", [
      createHash("sha256").update(token).digest("hex"), owner,
    ]);
    for (const id of ["photos", "other"]) {
      await db.query("INSERT INTO studio_sites(id,owner_id,payload) VALUES($1,$2,$3)", [id, owner, { id, slug: id }]);
    }
    const addImage = async (id, prefix, cloud = "testing") => {
      const publicId = prefix ? [prefix, owner, "photos", id].join("/") : null;
      const url = publicId ? `https://res.cloudinary.com/${cloud}/image/upload/v1/${publicId}.webp` : "/artwork/bundled.webp";
      await db.query("INSERT INTO studio_media(id,site_id,owner_id,payload,cloud_id) VALUES($1,'photos',$2,$3,$4)",
        [id, owner, { id, siteId: "photos", url }, publicId]);
      return { publicId, url };
    };
    const remove = (id, siteId = "photos") => fetch(base + "/api/workspace", {
      method: "POST",
      headers: { Origin: base, "Content-Type": "application/json", Prefer: "return=changes", Cookie: "arcadepress-session=" + token },
      body: JSON.stringify({ action: "deleteMedia", siteId, id }),
    });
    const pending = async (id) => (await db.query("SELECT deleting FROM studio_media WHERE site_id='photos' AND id=$1", [id])).rows[0]?.deleting;
    const current = await addImage("image", "ArcadePress");
    const legacy = await addImage("legacy", "apkfire");
    await addImage("bundled", null);
    await addImage("wrong-cloud", "ArcadePress", "different");

    assert.equal((await remove("image", "other")).status, 404);
    assert.equal((await remove("bundled")).status, 200);
    assert.equal(await pending("bundled"), undefined);
    assert.equal((await remove("wrong-cloud")).status, 503);
    assert.equal(await pending("wrong-cloud"), false);
    const page = { id: "page", siteId: "photos", type: "page", status: "draft", slug: "page", blocks: [], coverImage: current.url };
    await db.query("INSERT INTO studio_entries(id,site_id,owner_id,payload) VALUES('page','photos',$1,$2)", [owner, page]);
    assert.equal((await remove("image")).status, 409);
    assert.equal(await pending("image"), false);
    assert.equal(await readFile(log, "utf8"), "");
    await db.query("DELETE FROM studio_entries WHERE site_id='photos' AND id='page'");

    assert.equal((await remove("image")).status, 502);
    assert.equal(await pending("image"), true);
    await writeFile(reply, JSON.stringify({ status: 200, result: "not found" }));
    const retry = await remove("image");
    assert.equal(retry.status, 200);
    assert.deepEqual(await retry.json(), { action: "deleteMedia", siteId: "photos", id: "image" });
    assert.equal(await pending("image"), undefined);
    await writeFile(reply, JSON.stringify({ status: 200, result: "ok" }));
    assert.equal((await remove("legacy")).status, 200);
    assert.equal(await pending("legacy"), undefined);
    const requests = (await readFile(log, "utf8")).trim().split("\n").map(line => JSON.parse(line));
    assert.deepEqual(requests.map(req => req.public_id), [current.publicId, current.publicId, legacy.publicId]);
    for (const req of requests) {
      assert.equal(req.invalidate, "true");
      assert.equal(req.signature, createHash("sha256").update(`invalidate=true&public_id=${req.public_id}&timestamp=${req.timestamp}fixture-secret`).digest("hex"));
    }
  });
});

test("manual DNS settings and verification are scoped to each website", async (t) => {
  const zoneDir = await mkdtemp(join(tmpdir(), "arcadepress-dns-"));
  t.after(() => rm(zoneDir, { recursive: true, force: true }));
  const zone = join(zoneDir, "zone.json");
  const { base } = await testServer(t, {
    DOMAIN_TEST_ZONE: zone,
    NODE_OPTIONS: "--import=" + new URL("./fixtures/domain-dns.mjs", import.meta.url).href,
  });
  const [first, second] = (await (await fetch(base + "/api/workspace")).json()).sites;
  async function get(siteId) {
    const response = await fetch(base + "/api/domains?siteId=" + siteId);
    assert.equal(response.status, 200);
    return response.json();
  }
  let revision = null;
  const change = (action, settings = {}, expectedRevision = revision) => fetch(base + "/api/domains", {
    method: "POST",
    headers: { Origin: base, "Content-Type": "application/json" },
    body: JSON.stringify({ action, siteId: first.id, expectedRevision, ...settings }),
  });
  async function apply(action, settings) {
    const response = await change(action, settings);
    const result = await response.json();
    assert.equal(response.status, 200, result.error);
    revision = result.binding.revision;
    return result;
  }

  const primary = { hostname: "reader.example.com", recordType: "A", recordValue: "192.0.2.10" };
  const extra = { type: "A", value: "192.0.2.11" };
  const ipv6 = { type: "AAAA", value: "2001:db8::a" };
  const redirect = { hostname: "www.reader.example.com", recordType: "CNAME", recordValue: "edge.example.com" };
  const settings = { ...primary, additionalRecords: [extra, ipv6], redirect };
  const saved = await apply("save", settings);
  const proof = saved.records.find((record) => record.purpose === "ownership");
  assert.equal(proof.type, "TXT");
  assert.equal(proof.name, "_arcadepress." + primary.hostname);
  assert.match(proof.value, /^arcadepress-site-verification=.+$/);
  assert.deepEqual(await get(first.id), saved);
  assert.equal((await get(second.id)).binding, null);
  assert.deepEqual(saved.binding.additionalRecords, [extra, ipv6]);
  assert.deepEqual(saved.binding.redirect, redirect);
  assert.equal(saved.records.filter((record) => record.purpose === "traffic").length, 3);
  assert.ok(saved.records.some((record) => record.purpose === "redirect" &&
    record.name === redirect.hostname && record.type === "CNAME" && record.value === redirect.recordValue));

  for (const invalid of [
    { additionalRecords: [{ ...extra, value: "example.com" }] },
    { additionalRecords: [{ ...extra, value: primary.recordValue }] },
    { additionalRecords: [ipv6, { type: "AAAA", value: "2001:0db8:0:0:0:0:0:000a" }] },
    { additionalRecords: Array.from({ length: 9 }, (_, i) => ({ type: "A", value: "192.0.2." + (20 + i) })) },
    { recordValue: "" },
    { recordType: "CNAME", recordValue: "edge.example.com" },
    { redirect: { ...redirect, hostname: primary.hostname } },
    { redirect: { ...redirect, recordValue: "" } },
  ]) {
    assert.equal((await change("save", { ...settings, ...invalid })).status, 400);
  }
  assert.equal((await change("save", settings, null)).status, 409);
  assert.equal((await get(first.id)).binding.revision, revision);

  const zoneRecords = {
    ["TXT " + proof.name]: [[proof.value]],
    ["A " + primary.hostname]: [primary.recordValue],
    ["AAAA " + primary.hostname]: [ipv6.value],
    ["CNAME " + redirect.hostname]: ["wrong.example.com"],
  };
  await writeFile(zone, JSON.stringify(zoneRecords));
  const incomplete = await apply("verify");
  assert.equal(incomplete.binding.verifiedAt, null);
  assert.equal(incomplete.checks.traffic, "mismatch");
  zoneRecords["A " + primary.hostname].push(extra.value);
  await writeFile(zone, JSON.stringify(zoneRecords));
  const verified = await apply("verify");
  assert.ok(verified.binding.verifiedAt);
  assert.equal(verified.checks.ownership, "match");
  assert.equal(verified.checks.traffic, "match");
  const redirectIndex = verified.records.findIndex((record) => record.purpose === "redirect");
  assert.equal(verified.checks.recordResults[redirectIndex], "mismatch");
  zoneRecords["A " + primary.hostname] = "ETIMEOUT";
  await writeFile(zone, JSON.stringify(zoneRecords));
  const unavailable = await apply("verify");
  assert.equal(unavailable.checks.traffic, "unavailable");
  assert.equal(unavailable.binding.verifiedAt, verified.binding.verifiedAt);
  zoneRecords["A " + primary.hostname] = [primary.recordValue, extra.value];
  zoneRecords["CNAME " + redirect.hostname] = [redirect.recordValue + "."];
  await writeFile(zone, JSON.stringify(zoneRecords));
  const complete = await apply("verify");
  assert.ok(complete.checks.recordResults.every((result) => result === "match"));

  // An older client sends only the original three settings.
  const legacy = await apply("save", primary);
  assert.deepEqual(legacy.binding.additionalRecords, [extra, ipv6]);
  assert.deepEqual(legacy.binding.redirect, redirect);
  assert.equal(legacy.binding.verifiedAt, verified.binding.verifiedAt);
  const conflictingLegacy = { ...primary, recordType: "CNAME", recordValue: "edge.example.com" };
  assert.equal((await change("save", conflictingLegacy)).status, 400);
  const removedRedirect = await apply("save", { ...settings, redirect: null });
  assert.equal(removedRedirect.binding.verifiedAt, verified.binding.verifiedAt);
  assert.ok(!removedRedirect.records.some((record) => record.purpose === "redirect"));
  const cleared = await apply("save", { ...primary, additionalRecords: [], redirect: null });
  assert.equal(cleared.binding.verifiedAt, null);
  assert.equal(cleared.records.length, 2);
  assert.deepEqual(await get(first.id), cleared);
  assert.equal((await get(second.id)).binding, null);
});

test("local Google sign-in protects the SQLite workspace and revokes a signed-out session", async (t) => {
  const email = "editor@gmail.com";
  const { base, dir } = await testServer(t, {
    LOCAL_ADMIN_EMAIL: email,
    GOOGLE_CLIENT_ID: "local-tests.apps.googleusercontent.com",
    GOOGLE_CLIENT_SECRET: "local-test-client-secret",
  });
  const workspace = (cookie = "") => fetch(base + "/api/workspace", { headers: { Cookie: cookie } });
  const signedOut = await (await workspace()).json();
  assert.equal(signedOut.mode, "local");
  assert.equal(signedOut.googleSignIn, true);
  assert.equal(signedOut.user, null);
  for (const key of ["sites", "entries", "media"]) assert.deepEqual(signedOut[key], []);
  const admin = await fetch(base + "/admin");
  assert.equal(admin.status, 200);
  assert.match(await admin.text(), /Continue with Google/);
  const alias = await fetch(base.replace("127.0.0.1", "localhost") + "/admin", { redirect: "manual" });
  assert.equal(alias.status, 307);
  assert.equal(alias.headers.get("location"), base + "/admin");
  for (const path of ["/api/workspace", "/api/media"]) {
    const result = await fetch(base + path, { method: "POST", headers: { Origin: base } });
    assert.equal(result.status, 401, path);
  }
  assert.equal((await fetch(base + "/api/feedback/inbox")).status, 401);
  assert.equal((await fetch(base + "/sites/apk-arcade")).status, 200);

  const login = await fetch(base + "/auth/google", { redirect: "manual" });
  assert.equal(login.status, 303);
  const provider = new URL(login.headers.get("location"));
  assert.equal(provider.origin, "https://accounts.google.com");
  assert.equal(provider.searchParams.get("redirect_uri"), base + "/auth/callback");
  assert.equal(provider.searchParams.get("code_challenge_method"), "S256");
  const flowCookie = login.headers.get("set-cookie");
  assert.match(flowCookie, /HttpOnly/i);
  assert.match(flowCookie, /SameSite=lax/i);
  assert.doesNotMatch(flowCookie, /;\s*Secure\b/i);
  const callback = new URL("/auth/callback", base);
  callback.searchParams.set("state", provider.searchParams.get("state"));
  callback.searchParams.set("error", "access_denied");
  const cancelled = await fetch(callback, {
    headers: { Cookie: flowCookie.split(";")[0] },
    redirect: "manual",
  });
  assert.equal(cancelled.headers.get("location"), base + "/auth/problem?reason=cancelled");
  assert.equal((await (await workspace()).json()).user, null);

  // Seed a session in this test's disposable database so these checks never contact Google.
  const token = randomBytes(32).toString("base64url");
  const digest = createHash("sha256").update(token).digest("hex");
  const db = new DatabaseSync(join(dir, ".local", "workspace.sqlite"));
  try {
    db.prepare("INSERT INTO local_google_admins(email, google_sub, name) VALUES (?, ?, ?)")
      .run(email, "local-test-editor", "Local test editor");
    db.prepare("INSERT INTO local_admin_sessions(token_hash, email, expires_at) VALUES (?, ?, unixepoch()+3600)")
      .run(digest, email);
  } finally {
    db.close();
  }
  const cookie = "arcadepress-session=" + token;
  const authenticated = await (await workspace(cookie)).json();
  assert.equal(authenticated.mode, "local");
  assert.equal(authenticated.user.email, email);
  const site = authenticated.sites.find((item) => item.slug === "apk-arcade");
  assert.ok(site);
  const name = "Signed-in local editor's website";
  const updated = await fetch(base + "/api/workspace", {
    method: "POST",
    headers: { Origin: base, "Content-Type": "application/json", Cookie: cookie },
    body: JSON.stringify({ action: "saveSite", site: { ...site, name }, expectedRevision: site.revision ?? null }),
  });
  assert.equal(updated.status, 200);
  const full = await updated.json();
  assert.equal(full.user.email, email);
  assert.ok(full.sites.some((item) => item.id === site.id && item.name === name));
  assert.ok((await (await workspace(cookie)).json()).sites.some((item) => item.name === name));

  const signout = await fetch(base + "/auth/signout", {
    method: "POST", headers: { Origin: base, Cookie: cookie }, redirect: "manual",
  });
  assert.equal(signout.status, 303);
  assert.match(signout.headers.get("set-cookie"), /Max-Age=0/i);
  const revoked = await (await workspace(cookie)).json();
  assert.equal(revoked.user, null);
  assert.deepEqual(revoked.sites, []);
});

test("Appfire branding applies to fresh and existing starters while preserving custom branding", async (t) => {
  const { base, dir } = await testServer(t);
  const workspace = async () => (await (await fetch(base + "/api/workspace")).json());
  const { sites, entries } = await workspace();
  const demo = sites.find((site) => site.theme.appfire.referenceCatalog);
  const custom = sites.find((site) => site.id !== demo.id);
  assert.equal(demo.theme.name, "Appfire");
  assert.equal(custom.theme.name, "Appfire");
  assert.match(demo.theme.heroTitle, /Appfire/);
  assert.match(demo.theme.appfire.footerText, /Appfire/);
  assert.equal(demo.theme.appfire.logo, "/artwork/appfire-logo.png");
  assert.equal((await fetch(base + demo.theme.appfire.logo, { method: "HEAD" })).status, 200);

  const app = entries.find((entry) => entry.siteId === demo.id && entry.id === "appfire-pubg-mobile");
  assert.ok(app);
  const historicalApp = { ...app, id: "appyn-pubg-mobile", coverImage: app.coverImage.replace("appfire-catalog", "appyn-catalog") };
  const legacy = structuredClone(demo);
  legacy.theme.name = "Appyn";
  legacy.theme.heroTitle = "Theme Appyn for Android Apps";
  legacy.theme.appyn = legacy.theme.appfire;
  delete legacy.theme.appfire;
  Object.assign(legacy.theme.appyn, {
    logo: "/artwork/appyn-logo.png", footerLogo: "/artwork/appyn-logo.png",
    footerText: "© Copyright 2025 - Appyn Theme", amp: true,
  });
  custom.theme.name = "My Appyn edition";
  custom.theme.heroTitle = "From the Appyn desk";
  Object.assign(custom.theme.appfire, {
    referenceCatalog: true, logo: "/my-logo.png", footerText: "An Appyn fan site",
    footerCreditUrl: "https://example.org/team",
  });
  // Restore pre-rename records directly in this disposable database to exercise the read path.
  const db = new DatabaseSync(join(dir, ".local", "workspace.sqlite"));
  try {
    db.prepare("UPDATE state SET value = json_set(value, '$.sites', json(?)) WHERE id = 1")
      .run(JSON.stringify([legacy, custom]));
    db.prepare("UPDATE state SET value = json_set(value, '$.entries', json(?)) WHERE id = 1")
      .run(JSON.stringify(entries.map((entry) => entry === app ? historicalApp : entry)));
  } finally {
    db.close();
  }
  const { sites: restored, entries: restoredEntries } = await workspace();
  assert.equal(restoredEntries.find((entry) => entry.id === historicalApp.id).coverImage, app.coverImage);
  const theme = restored.find((site) => site.id === demo.id).theme;
  assert.equal(Object.hasOwn(theme, "appyn"), false);
  assert.equal(theme.name, demo.theme.name);
  assert.equal(theme.heroTitle, demo.theme.heroTitle);
  assert.equal(theme.appfire.footerText, demo.theme.appfire.footerText);
  assert.equal(theme.appfire.logo, demo.theme.appfire.logo);
  assert.equal(theme.appfire.footerLogo, demo.theme.appfire.logo);
  assert.deepEqual(restored.find((site) => site.id === custom.id).theme, custom.theme);

  const demoSearch = await fetch(base + "/appfire?s=minecraft", { redirect: "manual" });
  const bookmarkedSearch = await fetch(base + "/appyn?s=minecraft", { redirect: "manual" });
  assert.equal(demoSearch.status, 307);
  assert.match(demoSearch.headers.get("location"), /minecraft/);
  assert.equal(bookmarkedSearch.headers.get("location"), demoSearch.headers.get("location"));

  const homepage = await (await fetch(base + "/sites/" + demo.slug)).text();
  const featured = homepage.match(/<div class="ap-feature-strip"[\s\S]*?<\/section>/)?.[0] ?? "";
  assert.ok(featured.includes('href="/sites/' + demo.slug + "/" + app.slug + '"'));
  assert.doesNotMatch(featured, /src="\/artwork\/appyn-/);
  const detail = await fetch(base + "/sites/" + demo.slug + "/" + app.slug);
  const markup = await detail.text();
  assert.equal(detail.status, 200);
  assert.match(markup, /class="[^"]*\bappfire-app-intro\b/);
  assert.doesNotMatch(markup, /class="[^"]*\bappyn-/i);
  for (const suffix of ["", "/" + app.slug + "/amp"]) {
    const response = await fetch(base + "/sites/" + demo.slug + suffix);
    assert.equal(response.status, 200);
    const footer = (await response.text()).match(/<footer\b[^>]*>([\s\S]*?)<\/footer>/i)?.[1] ?? "";
    assert.match(footer, /Appfire/);
    assert.doesNotMatch(footer, /Appyn Theme/);
  }
});

test("homepage link previews use the website's saved sharing fields and fallbacks", async (t) => {
  const { base } = await testServer(t);
  const workspaceUrl = base + "/api/workspace";
  const workspace = async () => (await fetch(workspaceUrl)).json();
  const { sites, entries } = await workspace();
  let site = sites[0];
  const root = base + "/sites/" + site.slug;

  async function preview(path, { searchSeo, canonicalPath = path, graphPath = canonicalPath } = {}) {
    const response = await fetch(root + path, { headers: { "User-Agent": "WhatsApp/2.24.20.89" } });
    assert.equal(response.status, 200);
    const head = (await response.text()).match(/<head\b[^>]*>([\s\S]*?)<\/head>/i)?.[1];
    assert.ok(head);
    const canonical = head.match(/<link rel="canonical" href="([^"]*)"/)?.[1];
    const graphUrl = head.match(/<meta property="og:url" content="([^"]*)"/)?.[1];
    assert.equal(canonical?.replaceAll("&amp;", "&"), root + canonicalPath);
    assert.equal(graphUrl?.replaceAll("&amp;", "&"), root + graphPath);
    if (searchSeo) {
      assert.equal(head.match(/<title>([^<]*)<\/title>/)?.[1], searchSeo.title);
      assert.equal(head.match(/<meta name="description" content="([^"]*)"/)?.[1], searchSeo.description);
    }
    return Object.fromEntries(
      [...head.matchAll(/<meta (?:property|name)="((?:og|twitter):(?:title|description)|og:site_name)" content="([^"]*)"/g)]
        .map(([, key, value]) => [key, value]),
    );
  }
  async function write(change) {
    const response = await fetch(workspaceUrl, {
      method: "POST",
      headers: { Origin: base, "Content-Type": "application/json", Prefer: "return=changes" },
      body: JSON.stringify(change),
    });
    assert.equal(response.status, 200);
    return response.json();
  }
  async function save(theme, description = site.description) {
    site = (await write({
      action: "saveSite", site: { ...site, description, theme: { ...site.theme, ...theme } },
      expectedRevision: site.revision ?? null,
    })).site;
  }
  async function assertPreview(path, title, description, expectations) {
    assert.deepEqual(await preview(path, expectations), {
      "og:title": title, "twitter:title": title, "og:site_name": site.name,
      "og:description": description, "twitter:description": description,
    });
  }

  const shareTitle = "Printable reading guides";
  const shareDescription = "Find a reading guide for your next book.";
  const heroTitle = "The reading room";
  const heroSubtitle = "Explore the latest guides from our editors.";
  await save({
    heroTitle, heroSubtitle, shareTitle, shareDescription,
    appfire: { ...site.theme.appfire, amp: true, directVersionLinks: false },
  }, "Our website description.");
  const persisted = (await workspace()).sites.find((item) => item.id === site.id);
  assert.equal(persisted.theme.shareTitle, shareTitle);
  assert.equal(persisted.theme.shareDescription, shareDescription);
  await assertPreview("", shareTitle, shareDescription);

  for (const type of ["post", "page"]) {
    let entry = entries.find((item) => item.siteId === site.id && item.status === "published" && item.type === type
      && (type === "page" || item.blocks.some((block) => block.type === "game")));
    assert.ok(entry);
    const title = "Search title for this " + type;
    const description = "Search description for this " + type + ".";
    const sharing = { shareTitle: "Sharing a " + type, shareDescription: "A shared " + type + " description." };
    async function saveSeo(fields) {
      entry = (await write({
        action: "saveEntry", siteId: site.id, expectedUpdatedAt: entry.updatedAt,
        entry: { ...entry, seo: { ...entry.seo, ...fields } },
      })).entry;
    }
    await saveSeo({ title, description, canonical: "", ...sharing });
    const path = "/" + entry.slug;
    await assertPreview(path, sharing.shareTitle, sharing.shareDescription, { searchSeo: { title, description } });
    await assertPreview(path + "/amp", sharing.shareTitle, sharing.shareDescription, { canonicalPath: path });
    if (type === "post") {
      const game = entry.blocks.find((block) => block.type === "game");
      const release = { version: "1.2", date: "2024-08-01", url: "", shareTitle: "Earlier release", shareDescription: "About version 1.2." };
      const edited = { ...game, versions: [release], downloadShareTitle: "Download guide", downloadShareDescription: "Get the current release." };
      entry = (await write({
        action: "saveEntry", siteId: site.id, expectedUpdatedAt: entry.updatedAt,
        entry: { ...entry, blocks: entry.blocks.map((block) => block.id === game.id ? edited : block) },
      })).entry;
      const downloadPath = path + "/download";
      for (const url of [downloadPath, path + "?download=links"]) {
        await assertPreview(url, edited.downloadShareTitle, edited.downloadShareDescription, { canonicalPath: path, graphPath: downloadPath });
      }
      const markup = await (await fetch(root + path)).text();
      const versionLink = markup.match(/href="([^"]*\/versions\/1\.2-[a-z0-9]+)"/)?.[1];
      assert.ok(versionLink, "Expected a link to release 1.2 on the app page");
      const versionPath = new URL(versionLink, root).href.slice(root.length);
      await assertPreview(versionPath, release.shareTitle, release.shareDescription);
      const legacy = structuredClone(entry);
      const legacyGame = legacy.blocks.find((block) => block.id === game.id);
      delete legacyGame.downloadShareTitle;
      delete legacyGame.downloadShareDescription;
      delete legacyGame.versions[0].shareTitle;
      delete legacyGame.versions[0].shareDescription;
      entry = (await write({
        action: "saveEntry", siteId: site.id, expectedUpdatedAt: entry.updatedAt, entry: legacy,
      })).entry;
      const savedGame = entry.blocks.find((block) => block.id === game.id);
      assert.equal(savedGame.downloadShareTitle, edited.downloadShareTitle);
      assert.equal(savedGame.downloadShareDescription, edited.downloadShareDescription);
      assert.deepEqual(savedGame.versions, [release]);
    }
    await saveSeo({ shareTitle: "", shareDescription: "" });
    await assertPreview("/" + entry.slug, title, description);
  }

  await save({ directoryShares: [
    { kind: "blog", title: "Stories from {site}", description: "News from our editors." },
    { kind: "category", topic: "Action", title: "{topic} picks", description: "The {site} guide to {topic}." },
  ] });
  await assertPreview("?section=blog", "Stories from " + site.name, "News from our editors.");
  await assertPreview("?category=Action", "Action picks", "The " + site.name + " guide to Action.");
  await assertPreview("", shareTitle, shareDescription);

  await save({ shareTitle: " ", shareDescription: " " }, "  Our website description.  ");
  await assertPreview("", heroTitle, "Our website description.");
  await save({ heroTitle: "" }, "  ");
  await assertPreview("", site.name, heroSubtitle);
});

test(
  "workspace API protects revisions and returns scoped change receipts",
  { timeout: 90000 },
  async (t) => {
    const { base } = await testServer(t);
    const url = base + "/api/workspace";
    const write = (change, compact = true) =>
      fetch(url, {
        method: "POST",
        headers: {
          Origin: base,
          "Content-Type": "application/json",
          ...(compact ? { Prefer: "return=changes" } : {}),
        },
        body: JSON.stringify(change),
      });
    const snapshot = await (await fetch(url)).json();
    assert.equal(snapshot.mode, "local");
    const [first, second] = snapshot.sites;
    await t.test(
      "entry receipts, multi-site isolation and revision checks",
      async () => {
        const sample = snapshot.entries.find(
          (e) => e.siteId === first.id && e.status === "published",
        );
        const entry = {
          ...sample,
          id: "test-game",
          slug: "test-game",
          title: "Test game",
          status: "draft",
        };
        const create = {
          action: "saveEntry",
          siteId: first.id,
          entry,
          expectedUpdatedAt: null,
        };
        const created = await write(create);
        assert.equal(created.status, 200);
        const receipt = await created.json();
        assert.deepEqual(Object.keys(receipt).sort(), ["action", "entry"]);
        assert.equal(receipt.entry.title, entry.title);
        assert.equal((await write(create)).status, 409);
        assert.equal(
          (await fetch(base + "/sites/" + first.slug + "/" + entry.slug))
            .status,
          404,
        );

        const other = await write({
          ...create,
          siteId: second.id,
          entry: { ...entry, siteId: second.id },
        });
        assert.equal(other.status, 200);
        const edited = await write({
          ...create,
          entry: { ...entry, status: "published" },
          expectedUpdatedAt: receipt.entry.updatedAt,
        });
        assert.equal(edited.status, 200);
        const latest = (await edited.json()).entry;
        assert.notEqual(latest.updatedAt, receipt.entry.updatedAt);
        assert.equal(
          (await fetch(base + "/sites/" + first.slug + "/" + entry.slug))
            .status,
          200,
        );
        assert.equal(
          (await fetch(base + "/sites/" + second.slug + "/" + entry.slug))
            .status,
          404,
        );
        const deletion = {
          action: "deleteEntry",
          siteId: first.id,
          id: entry.id,
        };
        assert.equal(
          (
            await write({
              ...deletion,
              expectedUpdatedAt: receipt.entry.updatedAt,
            })
          ).status,
          409,
        );
        const removed = await write(
          { ...deletion, expectedUpdatedAt: latest.updatedAt },
          false,
        );
        assert.equal(removed.status, 200);
        const full = await removed.json();
        assert.equal(
          full.entries.some((e) => e.id === entry.id && e.siteId === first.id),
          false,
        );
        assert.ok(
          full.entries.some((e) => e.id === entry.id && e.siteId === second.id),
        );
      },
    );

    await t.test("upload receipts and HTTP cache validation", async () => {
      const artwork = await fetch(base + "/artwork/appfire-catalog/005b2714f0290c3830.png", { method: "HEAD" });
      assert.equal(artwork.status, 200);
      assert.match(artwork.headers.get("cache-control") ?? "", /max-age=86400/);
      const oldArtwork = await fetch(base + "/artwork/appyn-catalog/005b2714f0290c3830.png", { method: "HEAD", redirect: "manual" });
      assert.equal(oldArtwork.status, 308);
      assert.equal(new URL(oldArtwork.headers.get("location"), base).href, artwork.url);
      const pixels = await sharp({
        create: { width: 4, height: 4, channels: 3, background: "#e85d26" },
      })
        .png()
        .toBuffer();
      const form = new FormData();
      form.set("siteId", first.id);
      form.set("file", new Blob([pixels], { type: "image/png" }), "test.png");
      form.set("context", JSON.stringify({ kind: "theme", section: "../other-site" }));
      const invalid = await fetch(base + "/api/media", {
        method: "POST", headers: { Origin: base }, body: form,
      });
      assert.equal(invalid.status, 400);
      const uploadContext = { kind: "entry", entryId: "unsaved-post", entryType: "post", section: "cover" };
      form.set("context", JSON.stringify(uploadContext));
      const upload = await fetch(base + "/api/media", {
        method: "POST",
        headers: { Origin: base, Prefer: "return=changes" },
        body: form,
      });
      assert.equal(upload.status, 201);
      const image = await upload.json();
      assert.deepEqual(Object.keys(image).sort(), ["action", "asset"]);
      assert.deepEqual(image.asset.uploadContext, uploadContext);
      const served = await fetch(base + image.asset.url);
      assert.equal(served.headers.get("content-type"), "image/webp");
      const etag = served.headers.get("etag");
      assert.ok(etag);
      assert.equal(
        (
          await fetch(base + image.asset.url, {
            headers: { "If-None-Match": etag },
          })
        ).status,
        304,
      );
      const { sites } = await (await fetch(url)).json();
      const owner = sites.find((site) => site.id === first.id);
      const other = sites.find((site) => site.id === second.id);
      const setLogo = (site, footerLogo) => write({
        action: "saveSite",
        site: { ...site, theme: { ...site.theme, appfire: { ...site.theme.appfire, footerLogo } } },
        expectedRevision: site.revision ?? null,
      });
      const deleteImage = () => write({ action: "deleteMedia", siteId: first.id, id: image.asset.id });
      assert.equal((await setLogo(other, image.asset.url)).status, 409);
      const withLogo = await setLogo(owner, image.asset.url);
      assert.equal(withLogo.status, 200);
      assert.equal((await deleteImage()).status, 409);
      assert.equal((await setLogo((await withLogo.json()).site, owner.theme.appfire.footerLogo ?? "")).status, 200);
      assert.equal((await deleteImage()).status, 200);
      assert.equal(
        (
          await fetch(base + image.asset.url, {
            headers: { "If-None-Match": etag },
          })
        ).status,
        404,
      );
    });

    await t.test(
      "each reader document receives its own script nonce",
      async () => {
        const url = base + "/sites/" + first.slug;
        const policy = async () => {
          const response = await fetch(url);
          assert.equal(response.status, 200);
          const header = response.headers.get("Content-Security-Policy") ?? "";
          assert.match(header, /strict-dynamic/);
          const nonce = header.match(/'nonce-([^']+)'/)?.[1];
          assert.ok(nonce);
          assert.ok((await response.text()).includes('nonce="' + nonce + '"'));
          return nonce;
        };
        assert.notEqual(await policy(), await policy());
      },
    );

    await t.test("theme search is omitted only on app detail pages", async () => {
      const published = snapshot.entries.filter(
        (entry) => entry.siteId === first.id && entry.status === "published",
      );
      const app = published.find((entry) => entry.postKind === "app");
      const blog = published.find((entry) => entry.postKind === "blog");
      assert.ok(app && blog, "Expected published app and blog fixtures");
      const root = base + "/sites/" + first.slug;
      const paths = [
        ["/" + app.slug, false],
        ["/" + app.slug + "/download", false],
        ["/" + app.slug + "/amp", false],
        ["/" + blog.slug, true],
        ["/" + blog.slug + "/amp", true],
        ["?category=" + encodeURIComponent(app.category), true],
        ["", true],
      ];
      const workspace = await (await fetch(url)).json();
      let site = workspace.sites.find((item) => item.id === first.id);
      for (const [headerSearch, singleSubheader] of [[true, false], [false, false], [false, true]]) {
        const theme = {
          ...site.theme,
          appfire: { ...site.theme.appfire, amp: true, headerSearch, singleSubheader },
        };
        const saved = await write({
          action: "saveSite",
          site: { ...site, theme },
          expectedRevision: site.revision ?? null,
        });
        assert.equal(saved.status, 200);
        site = (await saved.json()).site;
        for (const [path, expectSearch] of paths) {
          const response = await fetch(root + path);
          assert.equal(response.status, 200, path);
          const markup = await response.text();
          assert.equal(
            /<form\b[^>]*\brole="search"/i.test(markup),
            expectSearch,
            `Search on ${path || "/"} (headerSearch=${headerSearch}, singleSubheader=${singleSubheader})`,
          );
        }
      }
    });

    await t.test("page widths persist per website and apply to the reader and AMP", async () => {
      const siteId = first.id;
      let site = (await (await fetch(url)).json()).sites.find((item) => item.id === siteId);
      const original = site.theme.appfire;
      const otherWidth = second.theme.appfire.width;
      const root = base + "/sites/" + site.slug;
      const app = snapshot.entries.find((entry) => entry.siteId === siteId && entry.status === "published" && entry.postKind === "app");
      const save = async (options) => {
        const response = await write({
          action: "saveSite", site: { ...site, theme: { ...site.theme, appfire: options } },
          expectedRevision: site.revision ?? null,
        });
        assert.equal(response.status, 200);
        site = (await response.json()).site;
      };
      for (const width of ["fixed", "full", "container", "container-lg", "container-xl", "container-xxl", "container-md"]) {
        await save({ ...original, amp: true, width });
        assert.equal(site.theme.appfire.width, width);
      }
      const saved = await (await fetch(url)).json();
      assert.equal(saved.sites.find((item) => item.id === siteId).theme.appfire.width, "container-md");
      assert.equal(saved.sites.find((item) => item.id === second.id).theme.appfire.width, otherWidth);
      const home = await (await fetch(root)).text();
      assert.match(home, /data-page-width="container-md"/);
      const amp = await (await fetch(root + "/" + app.slug + "/amp")).text();
      const css = amp.match(/<style amp-custom[^>]*>([\s\S]*?)<\/style>/)?.[1] ?? "";
      assert.match(css, /@media\s*\(min-width:\s*768px\)\s*\{[^}]*--arc-content-width:\s*720px/);
      assert.doesNotMatch(css, /@media\s*\(min-width:\s*576px\)\s*\{[^}]*--arc-content-width/);
      await save(original);
    });

    await t.test("footer edits persist across public pages and stay scoped to one site", async () => {
      const workspace = await (await fetch(url)).json();
      let site = workspace.sites.find((item) => item.id === first.id);
      const original = site.theme.appfire;
      const apps = workspace.entries.filter(
        (entry) => entry.siteId === site.id && entry.status === "published" && entry.postKind === "app",
      );
      const detail = apps[0];
      const pick = apps.findLast((entry) => entry.category !== detail.category);
      assert.ok(pick, "Expected an app from outside the requested category");
      const root = "/sites/" + site.slug;
      async function footerAt(path) {
        const response = await fetch(base + path);
        assert.equal(response.status, 200, path);
        const html = await response.text();
        return html.match(/<footer class="ap-footer\b[^"]*"[^>]*>([\s\S]*?)<\/footer>/i)?.[1] ?? "";
      }
      async function saveFooter(options) {
        const response = await write({
          action: "saveSite",
          site: { ...site, theme: { ...site.theme, appfire: options } },
          expectedRevision: site.revision ?? null,
        });
        assert.equal(response.status, 200);
        site = (await response.json()).site;
      }

      assert.match(await footerAt(root), /Most viewed Apps/i);
      const columns = [
        { kind: "text", title: "From the editors", text: "Fresh picks every Friday." },
        { kind: "selectedApps", title: "Staff picks", appIds: [pick.id] },
      ];
      const options = {
        ...original,
        amp: true,
        footerColumns: columns,
        footerLogo: "https://example.org/footer-wordmark.png",
        footerText: "Arcade editorial team",
        footerCreditUrl: "https://example.org/editorial",
        menus: { ...original.menus, footer: [{ id: "desk", label: "Contact the desk", url: "/" }] },
      };
      await saveFooter(options);
      const reloaded = await (await fetch(url)).json();
      assert.deepEqual(reloaded.sites.find((item) => item.id === site.id).theme.appfire.footerColumns, columns);
      for (const path of [root, root + "?category=" + encodeURIComponent(detail.category), root + "/" + detail.slug]) {
        const footer = await footerAt(path);
        assert.match(footer, /From the editors[\s\S]*Fresh picks every Friday\.[\s\S]*Staff picks/);
        assert.ok(footer.includes('href="' + root + "/" + pick.slug + '"'), path);
        assert.match(footer, /src="https:\/\/example\.org\/footer-wordmark\.png"/);
        assert.match(footer, /Arcade editorial team/);
        assert.match(footer, /href="https:\/\/example\.org\/editorial"/);
        assert.match(footer, /Contact the desk/);
      }
      const amp = await fetch(base + root + "/" + detail.slug + "/amp");
      assert.equal(amp.status, 200);
      const ampFooter = (await amp.text()).match(/<footer\b[^>]*>([\s\S]*?)<\/footer>/)?.[1] ?? "";
      assert.match(ampFooter, /<a\b[^>]*href="https:\/\/example\.org\/editorial"[^>]*>Arcade editorial team<\/a>/);
      assert.match(ampFooter, /From the editors[\s\S]*Staff picks/);
      assert.ok(ampFooter.includes('href="' + root + "/" + pick.slug + '"'));
      assert.doesNotMatch(await footerAt("/sites/" + second.slug), /Staff picks|Arcade editorial team/);

      await saveFooter({ ...options, footerColumns: [], showFooterCredit: false, showFooterLinks: false, showFooterLogo: false });
      assert.doesNotMatch(await footerAt(root), /<h2\b|footer-wordmark\.png|Arcade editorial team|Contact the desk/);
      const legacy = { ...options };
      for (const key of ["footerColumns", "showFooterCredit", "showFooterLinks", "showFooterLogo"]) delete legacy[key];
      await saveFooter(legacy);
      assert.doesNotMatch(await footerAt(root), /<h2\b|Arcade editorial team|Contact the desk/);
      await saveFooter({
        ...original,
        footerColumns: [{ kind: "latest", limit: 3 }, { kind: "mostViewed", limit: 3 }, { kind: "categories" }],
        footerLogo: "",
        footerCreditUrl: "",
        showFooterCredit: true, showFooterLinks: true, showFooterLogo: true,
      });
      assert.match(await footerAt(root), /Most viewed Apps/i);
    });

    await t.test("menu locations can be hidden independently and restored with their links", async () => {
      const readSite = async () => (await (await fetch(url)).json()).sites.find((item) => item.id === first.id);
      let site = await readSite();
      const root = base + "/sites/" + site.slug;
      const app = snapshot.entries.find((entry) => entry.siteId === site.id && entry.status === "published" && entry.postKind === "app");
      const menus = {
        header: [{ id: "guides", label: "Editorial guides", url: "/" }],
        mobile: [],
        footer: [{ id: "staff", label: "Meet the editors", url: "/" }],
      };
      async function save(options) {
        const response = await write({
          action: "saveSite",
          site: { ...site, theme: { ...site.theme, appfire: { ...site.theme.appfire, ...options } } },
          expectedRevision: site.revision ?? null,
        });
        assert.equal(response.status, 200);
        site = (await response.json()).site;
      }
      const markup = async (path = root) => {
        const response = await fetch(path);
        assert.equal(response.status, 200);
        return (await response.text()).replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "");
      };
      const main = /<nav\b[^>]*aria-label="Main navigation"/;
      const mobile = /<nav\b[^>]*aria-label="Mobile shortcuts"/;
      const footer = /<nav\b[^>]*aria-label="Footer navigation"/;

      await save({ menus, amp: true, showHeaderMenu: false, mobileMenu: true, showFooterLinks: true });
      const hiddenHeader = await markup();
      assert.doesNotMatch(hiddenHeader, main);
      assert.doesNotMatch(hiddenHeader, /Open site menu|Editorial guides/);
      assert.match(hiddenHeader, mobile);
      assert.match(hiddenHeader, /Meet the editors/);
      assert.match(await markup(base + "/sites/" + second.slug), main);

      // Older clients can update the other menu locations without sending the header flag.
      await save({ showHeaderMenu: undefined, mobileMenu: false, showFooterLinks: false });
      const reloaded = await readSite();
      assert.equal(reloaded.theme.appfire.showHeaderMenu, false);
      assert.deepEqual(reloaded.theme.appfire.menus, menus);
      const hidden = await markup();
      for (const pattern of [main, mobile, footer, /ap-has-bottom/]) assert.doesNotMatch(hidden, pattern);
      assert.doesNotMatch(await markup(root + "/" + app.slug + "/amp"), footer);

      await save({ showHeaderMenu: true, mobileMenu: true, showFooterLinks: true });
      const restored = await markup();
      for (const pattern of [main, mobile, footer, /Editorial guides/, /Meet the editors/]) assert.match(restored, pattern);
      assert.match(await markup(root + "/" + app.slug + "/amp"), /Meet the editors/);
    });

    await t.test("entry ad placements are opt-in on the public reader and AMP", async () => {
      const workspace = await (await fetch(url)).json();
      const site = workspace.sites.find((item) => item.id === first.id);
      const published = workspace.entries.filter((entry) => entry.siteId === site.id && entry.status === "published");
      let app = published.find((entry) => entry.postKind === "app");
      const page = published.find((entry) => entry.type === "page");
      const blog = published.find((entry) => entry.postKind === "blog");
      const slots = ["header", "single", "singleMiddle", "sidebar", "footer"];
      const ads = { ...site.theme.appfire.ads };
      for (const slot of slots) {
        ads[slot] = { desktop: "/artwork/appfire-demo-ad.webp", mobile: "", alt: "Test placement " + slot, url: "" };
      }
      const appfire = { ...site.theme.appfire, ads, amp: true, singleSidebar: "right" };
      const saved = await write({ action: "saveSite", site: { ...site, theme: { ...site.theme, appfire } }, expectedRevision: site.revision });
      assert.equal(saved.status, 200);

      async function checkAds(path, expected) {
        const response = await fetch(base + "/sites/" + site.slug + "/" + path);
        assert.equal(response.status, 200, path);
        const markup = await response.text();
        const visible = [...markup.matchAll(/<(?:img|amp-img)\b[^>]*\balt="Test placement (\w+)"/g)]
          .map((match) => match[1]).sort();
        assert.deepEqual(visible, [...expected].sort(), path);
      }
      async function savePlacements(disabledAds) {
        const response = await write({
          action: "saveEntry", siteId: site.id, entry: { ...app, disabledAds }, expectedUpdatedAt: app.updatedAt,
        });
        assert.equal(response.status, 200);
        app = (await response.json()).entry;
        assert.deepEqual(app.disabledAds, disabledAds);
      }

      await checkAds(app.slug, []);
      await checkAds(app.slug + "/amp", []);
      await savePlacements([]);
      await checkAds(app.slug, slots);
      await checkAds(app.slug + "/amp", ["single", "singleMiddle"]);
      await savePlacements(["header", "singleMiddle", "sidebar", "footer"]);
      await checkAds(app.slug, ["single"]);
      await checkAds(app.slug + "/amp", ["single"]);
      await checkAds(page.slug, []);
      await checkAds(blog.slug, []);
    });
  },
);
