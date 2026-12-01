import "server-only";
import { Pool, type PoolClient } from "pg";
import { neonConfig, StudioError } from "./server-config";

const processState = globalThis as typeof globalThis & { studioPostgres?: Pool };

export function neonPool(): Pool {
  if (processState.studioPostgres) return processState.studioPostgres;
  const config = neonConfig();
  if (!config) throw new StudioError(503, "Configure DATABASE_URL to use Neon.");
  const url = new URL(config.connectionString);
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  // Keep TLS certificate and hostname verification active on hosted connections.
  if (!local) url.searchParams.set("sslmode", "verify-full");
  const pool = new Pool({
    connectionString: url.href,
    enableChannelBinding: true,
    max: 5,
    idleTimeoutMillis: 15_000,
    connectionTimeoutMillis: 12_000,
    application_name: "arcadepress",
  });
  pool.on("error", () => console.error("An idle ArcadePress database connection closed."));
  processState.studioPostgres = pool;
  return pool;
}

export async function withTransaction<T>(work: (client: PoolClient) => Promise<T>) {
  const client = await neonPool().connect();
  let discard = false;
  try {
    await client.query("BEGIN");
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch {
      discard = true;
    }
    throw error;
  } finally {
    client.release(discard);
  }
}

export function databaseError(error: unknown): StudioError {
  if (error instanceof StudioError) return error;
  const code = error instanceof Error && "code" in error ? error.code : undefined;
  if (code === "23505")
    return new StudioError(409, "This address or ID is already in use.");
  if (code === "23503" || code === "40001" || code === "40P01")
    return new StudioError(409, "The workspace changed. Refresh and try again.");
  if (code === "42501")
    return new StudioError(403, "This account does not have access to that content.");
  return new StudioError(503, "The database is unavailable. Check the Neon connection and schema.", { cause: error });
}
