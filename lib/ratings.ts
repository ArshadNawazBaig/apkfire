import "server-only";
import { cookies } from "next/headers";
import { createHash, randomUUID } from "node:crypto";
import { StudioError, neonConfigured } from "./server-config";
import { databaseError, feedbackReaderSchema, neonPool } from "./neon";
import { localFeedbackEntry } from "./local-feedback-entry";
import { localDatabase } from "./local-store";
import { entryKind } from "./theme-defaults";

export interface VoteTotals {
  points: number;
  votes: number;
}

function publishedLocalApp(siteId: string, entryId: string) {
  const target = localFeedbackEntry(siteId, entryId);
  if (!target?.options.showStars || target.entry.type !== "post" || entryKind(target.entry) !== "app")
    throw new StudioError(404, "Ratings are unavailable for this app.");
}
function localTotals(siteId: string, entryId: string): VoteTotals {
  const row = localDatabase()
    .prepare(
      "SELECT coalesce(sum(stars),0) AS points, count(*) AS votes FROM reader_votes WHERE site_id=? AND entry_id=?",
    )
    .get(siteId, entryId);
  return { points: Number(row?.points ?? 0), votes: Number(row?.votes ?? 0) };
}
export async function voteTotals(
  siteId: string,
  entryId: string,
): Promise<VoteTotals> {
  if (!neonConfigured()) {
    publishedLocalApp(siteId, entryId);
    return localTotals(siteId, entryId);
  }
  const { rows } = await neonPool().query<{ totals: VoteTotals }>(
    `SELECT ${feedbackReaderSchema}.studio_vote_totals($1,$2) AS totals`, [siteId, entryId],
  );
  return rows[0].totals;
}
export async function vote(
  siteId: string,
  entryId: string,
  stars: number,
  secure: boolean,
) {
  const jar = await cookies();
  let reader = jar.get("arcade-rating")?.value;
  if (!reader || !/^[\da-f-]{36}$/i.test(reader)) {
    reader = randomUUID();
    jar.set("arcade-rating", reader, {
      httpOnly: true,
      secure,
      sameSite: "strict",
      path: "/api/feedback/rating",
      maxAge: 31536000,
    });
  }
  const key = createHash("sha256")
    .update(siteId + ":" + reader)
    .digest("hex");
  if (neonConfigured()) {
    try {
      const { rows } = await neonPool().query<{ totals: VoteTotals }>(
        `SELECT ${feedbackReaderSchema}.studio_vote($1,$2,$3,$4) AS totals`,
        [siteId, entryId, key, stars],
      );
      return rows[0].totals;
    } catch (error) {
      if (error instanceof Error && "code" in error) {
        if (error.code === "SF001") throw new StudioError(404, "Ratings are unavailable for this app.");
        if (error.code === "SF004") throw new StudioError(429, "Please try again in a few minutes.");
      }
      throw databaseError(error);
    }
  }
  const db = localDatabase();
  db.exec("BEGIN IMMEDIATE");
  try {
    publishedLocalApp(siteId, entryId);
    const now = Date.now();
    const since = now - 600_000;
    db.prepare("DELETE FROM reader_vote_activity WHERE site_id=? AND created_at<?").run(siteId, since);
    const n = db
      .prepare(
        `SELECT (SELECT count(*) FROM reader_votes WHERE site_id=? AND created_at>=?) +
                (SELECT count(*) FROM reader_vote_activity WHERE site_id=?) AS n`,
      )
      .get(siteId, since, siteId);
    if (Number(n?.n) >= 200)
      throw new StudioError(429, "Please try again in a few minutes.");
    const changed = db.prepare(
      "UPDATE reader_votes SET stars=? WHERE site_id=? AND entry_id=? AND reader_key=?",
    ).run(stars, siteId, entryId, key);
    if (changed.changes) {
      db.prepare("INSERT INTO reader_vote_activity(site_id,created_at) VALUES(?,?)").run(siteId, now);
    } else {
      db.prepare(
        "INSERT INTO reader_votes(site_id,entry_id,reader_key,stars,created_at) VALUES(?,?,?,?,?)",
      ).run(siteId, entryId, key, stars, now);
    }
    const totals = localTotals(siteId, entryId);
    db.exec("COMMIT");
    return totals;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}
