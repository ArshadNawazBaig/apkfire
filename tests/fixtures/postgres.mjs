import { execFile } from "node:child_process";
import { randomBytes } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import pg from "pg";

const exec = promisify(execFile);
const root = fileURLToPath(new URL("../../", import.meta.url));

export async function disposablePostgres(t, dir) {
  let bin;
  try {
    bin = (await exec("pg_config", ["--bindir"])).stdout.trim();
    await exec(join(bin, "initdb"), ["--version"]);
  } catch {
    t.skip("PostgreSQL server binaries are required for this integration test.");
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
