import { readFile } from "node:fs/promises";
import pg from "pg";

class SetupError extends Error {}

async function setup() {
  const address =
    process.env.DATABASE_URL_UNPOOLED?.trim() ||
    process.env.DATABASE_URL?.trim();
  if (!address)
    throw new SetupError(
      "Set DATABASE_URL in the setup environment to initialize Neon.",
    );
  let url;
  try {
    url = new URL(address);
    if (!["postgresql:", "postgres:"].includes(url.protocol) || !url.hostname)
      throw new Error();
  } catch {
    throw new SetupError("Enter a valid PostgreSQL connection string.");
  }
  if (!["localhost", "127.0.0.1", "[::1]"].includes(url.hostname))
    url.searchParams.set("sslmode", "verify-full");
  const client = new pg.Client({
    connectionString: url.href,
    enableChannelBinding: true,
    connectionTimeoutMillis: 15000,
  });
  await client.connect();
  try {
    const promote = process.argv.indexOf("--super-admin");
    if (promote !== -1) {
      const email = process.argv[promote + 1]?.trim().toLowerCase();
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
        throw new SetupError("Pass the email of an approved Google account after --super-admin.");
      const { rowCount } = await client.query(
        `UPDATE private.studio_admins SET is_super_admin = true
         WHERE email = $1 AND enabled AND nullif(google_sub, '') IS NOT NULL`,
        [email],
      );
      if (rowCount !== 1)
        throw new SetupError("The account must be approved, enabled and signed in with Google at least once.");
      console.log("Super admin access is enabled for the selected account.");
      return;
    }
    const schemas = ["auth", "schema", "catalog", "feedback"];
    if (process.argv.includes("--grant-runtime")) schemas.push("runtime");
    for (const name of schemas) {
      const sql = await readFile(
        new URL(`../neon/${name}.sql`, import.meta.url),
        "utf8",
      );
      try {
        await client.query(sql);
      } catch (error) {
        if (name === "runtime" && error.code === "P0001")
          throw new SetupError(
            "Create a basic arcadepress_app LOGIN without owner or administrator privileges, then rerun --grant-runtime.",
          );
        throw new SetupError(
          `Could not apply neon/${name}.sql. Check schema permissions (${error.code || "database error"}).`,
        );
      }
      console.log(`Applied neon/${name}.sql`);
    }
  } finally {
    await client.end();
  }
}

setup().catch((error) => {
  // Driver errors can contain deployment details. Keep credentials out of setup logs.
  console.error(
    error instanceof SetupError
      ? error.message
      : "Neon setup failed. Check the connection and schema owner credentials.",
  );
  process.exitCode = 1;
});
