import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { access, cp, mkdtemp, rm, symlink } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import test from "node:test";
import sharp from "sharp";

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
      return base;
    await delay(250);
  }
  throw new Error("The disposable studio did not start. " + output);
}

test("Google sign-in shows setup guidance when the OAuth client is missing", async (t) => {
  const base = await testServer(t, { DATABASE_URL: "postgresql://localhost:1/unused" });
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

test(
  "workspace API protects revisions and returns scoped change receipts",
  { timeout: 90000 },
  async (t) => {
    const base = await testServer(t);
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
      const artwork = await fetch(base + "/artwork/appyn-catalog/005b2714f0290c3830.png", { method: "HEAD" });
      assert.equal(artwork.status, 200);
      assert.match(artwork.headers.get("cache-control") ?? "", /max-age=86400/);
      const pixels = await sharp({
        create: { width: 4, height: 4, channels: 3, background: "#e85d26" },
      })
        .png()
        .toBuffer();
      const form = new FormData();
      form.set("siteId", first.id);
      form.set("file", new Blob([pixels], { type: "image/png" }), "test.png");
      const upload = await fetch(base + "/api/media", {
        method: "POST",
        headers: { Origin: base, Prefer: "return=changes" },
        body: form,
      });
      assert.equal(upload.status, 201);
      const image = await upload.json();
      assert.deepEqual(Object.keys(image).sort(), ["action", "asset"]);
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
        site: { ...site, theme: { ...site.theme, appyn: { ...site.theme.appyn, footerLogo } } },
        expectedRevision: site.revision ?? null,
      });
      const deleteImage = () => write({ action: "deleteMedia", siteId: first.id, id: image.asset.id });
      assert.equal((await setLogo(other, image.asset.url)).status, 409);
      const withLogo = await setLogo(owner, image.asset.url);
      assert.equal(withLogo.status, 200);
      assert.equal((await deleteImage()).status, 409);
      assert.equal((await setLogo((await withLogo.json()).site, owner.theme.appyn.footerLogo ?? "")).status, 200);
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
          appyn: { ...site.theme.appyn, amp: true, headerSearch, singleSubheader },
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

    await t.test("footer edits persist across public pages and stay scoped to one site", async () => {
      const workspace = await (await fetch(url)).json();
      let site = workspace.sites.find((item) => item.id === first.id);
      const original = site.theme.appyn;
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
          site: { ...site, theme: { ...site.theme, appyn: options } },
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
      assert.deepEqual(reloaded.sites.find((item) => item.id === site.id).theme.appyn.footerColumns, columns);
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
  },
);
