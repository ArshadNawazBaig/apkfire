import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import { z } from "zod";
import { localDatabase } from "./local-store";
import { databaseError, feedbackReaderSchema, neonPool, publicReaderSchema } from "./neon";
import { localFeedbackEntry } from "./local-feedback-entry";
import { readLimited, StudioError, neonConfigured } from "./server-config";
import { verifyCaptcha } from "./recaptcha-server";
import { verifySite, type WorkspaceSession } from "./workspace";
import { idSchema } from "./validation";
import type {
  FeedbackItem,
  FeedbackStatus,
  FeedbackSubmission,
  PublicComment,
} from "./feedback-types";

const pageSize = 30;
export const pageSchema = z.coerce.number().int().min(1).max(100000).default(1);
export const submissionSchema = z
  .object({
    siteId: idSchema,
    captchaToken: z.string().max(8192).optional(),
    entryId: idSchema,
    kind: z.enum(["comment", "report"]),
    name: z.string().trim().max(80).default(""),
    email: z.union([z.literal(""), z.email().max(254)]).optional(),
    message: z
      .string()
      .trim()
      .min(1, "Write a message before submitting.")
      .max(2000),
  })
  .refine(
    (value) => value.kind !== "comment" || value.name.length > 0,
    "Enter a name for your comment.",
  );

export async function feedbackBody(request: Request) {
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json")
    throw new StudioError(415, "Send the form as JSON.");
  const buffer = await readLimited(request, 16 * 1024);
  try {
    return JSON.parse(buffer.toString("utf8")) as unknown;
  } catch {
    throw new StudioError(400, "The form could not be read.");
  }
}

async function fingerprint(siteId: string, secure: boolean) {
  const jar = await cookies();
  let reader = jar.get("studio-reader")?.value;
  if (!reader || !/^[\da-f-]{36}$/i.test(reader)) {
    reader = randomUUID();
    jar.set("studio-reader", reader, {
      httpOnly: true,
      secure,
      sameSite: "strict",
      path: "/api/feedback",
      maxAge: 86400,
    });
  }
  return createHash("sha256")
    .update(siteId)
    .update(":")
    .update(reader)
    .digest("hex");
}

export async function publicComments(
  siteId: string,
  entryId: string,
): Promise<PublicComment[]> {
  if (!neonConfigured()) {
    const target = localFeedbackEntry(siteId, entryId);
    if (!target || target.options.comments === "off") return [];
    return localDatabase()
      .prepare(
        `SELECT id,name,message,created_at AS createdAt FROM reader_feedback
      WHERE site_id=? AND entry_id=? AND kind='comment' AND status='approved' ORDER BY created_at DESC,id LIMIT 50`,
      )
      .all(siteId, entryId) as unknown as PublicComment[];
  }
  const { rows } = await neonPool().query(
    `SELECT id, name, message, created_at FROM ${feedbackReaderSchema}.studio_public_comments($1, $2)`,
    [siteId, entryId],
  );
  return rows.map(({ id, name, message, created_at }) => ({
    id, name, message, createdAt: created_at.toISOString(),
  }));
}

function writeLocal(input: FeedbackSubmission, visitor: string) {
  const db = localDatabase();
  db.exec("BEGIN IMMEDIATE");
  try {
    const target = localFeedbackEntry(input.siteId, input.entryId);
    if (!target) throw new StudioError(404, "This entry is unavailable.");
    const { options } = target;
    if (
      (input.kind === "comment" && options.comments === "off") ||
      (input.kind === "report" && !options.reports)
    ) {
      throw new StudioError(403, "This form is closed.");
    }
    const email =
      input.kind === "report" && options.reportEmail ? input.email?.trim() : "";
    if (input.kind === "report" && options.reportEmail && !email)
      throw new StudioError(400, "Enter an email address for the report.");
    const since = new Date(Date.now() - 600000).toISOString();
    const count = db
      .prepare(
        "SELECT count(*) AS total, count(CASE WHEN fingerprint=? THEN 1 END) AS visitor FROM reader_feedback WHERE site_id=? AND created_at>=?",
      )
      .get(visitor, input.siteId, since);
    if (Number(count?.total) >= 40 || Number(count?.visitor) >= 3)
      throw new StudioError(
        429,
        "Please wait a few minutes before sending another message.",
      );
    db.prepare(
      "INSERT INTO reader_feedback(id,site_id,entry_id,kind,name,email,message,status,fingerprint,created_at) VALUES (?,?,?,?,?,?,?,'pending',?,?)",
    ).run(
      randomUUID(),
      input.siteId,
      input.entryId,
      input.kind,
      input.name,
      email || "",
      input.message,
      visitor,
      new Date().toISOString(),
    );
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

export async function addFeedback(
  input: FeedbackSubmission & { captchaToken?: string },
  secure: boolean,
  hostname: string,
) {
  const visitor = await fingerprint(input.siteId, secure);
  if (!neonConfigured()) return writeLocal(input, visitor);
  let captchaVerified = false;
  try {
    if (input.kind === "report") {
      const { rows } = await neonPool().query(
        `SELECT ${publicReaderSchema}.studio_theme_options(payload)#>>'{publishing,recaptchaReports}' AS enabled FROM ${publicReaderSchema}.studio_sites WHERE id=$1`,
        [input.siteId],
      );
      if (rows[0]?.enabled === "true") {
        await verifyCaptcha("v3", input.captchaToken, hostname);
        captchaVerified = true;
      }
    }
    await neonPool().query(
      `SELECT ${feedbackReaderSchema}.studio_submit_feedback($1,$2,$3,$4,$5,$6,$7,$8)`,
      [input.siteId, input.entryId, input.kind, input.name, input.email || "", input.message, visitor, captchaVerified],
    );
  } catch (error) {
    const codes: Record<string, [number, string]> = {
      SF001: [404, "This entry is unavailable."],
      SF002: [403, "This form is closed."],
      SF003: [400, "Check the form fields and enter the requested email address."],
      SF004: [429, "Please wait a few minutes before sending another message."],
      SF005: [403, "Complete verification and try again."],
    };
    const known = error instanceof Error && "code" in error && codes[String(error.code)];
    if (known) throw new StudioError(...known);
    throw databaseError(error);
  }
}

export async function feedbackInbox(
  session: WorkspaceSession,
  siteId: string,
  page: number,
): Promise<FeedbackItem[]> {
  await verifySite(session, siteId);
  const offset = (page - 1) * pageSize;
  if (!session)
    return localDatabase()
      .prepare(
        `SELECT id,site_id AS siteId,entry_id AS entryId,kind,name,email,message,status,created_at AS createdAt
    FROM reader_feedback WHERE site_id=? ORDER BY created_at DESC,id LIMIT ? OFFSET ?`,
      )
      .all(siteId, pageSize, offset) as unknown as FeedbackItem[];
  const { rows } = await neonPool().query(
    `SELECT f.id, f.site_id AS "siteId", f.entry_id AS "entryId", f.kind, f.name,
            f.email, f.message, f.status, f.created_at AS "createdAt"
       FROM public.studio_feedback f JOIN public.studio_sites s ON s.id=f.site_id
      WHERE s.owner_id=$1 AND s.id=$2 ORDER BY f.created_at DESC, f.id LIMIT $3 OFFSET $4`,
    [session.user.id, siteId, pageSize, offset],
  );
  return rows.map(row => ({ ...row, createdAt: row.createdAt.toISOString() })) as FeedbackItem[];
}

export async function moderate(
  session: WorkspaceSession,
  siteId: string,
  id: string,
  status: Exclude<FeedbackStatus, "pending">,
) {
  await verifySite(session, siteId);
  const kinds =
    status === "approved"
      ? ["comment"]
      : status === "resolved"
        ? ["report"]
        : ["comment", "report"];
  if (!session) {
    const changed = localDatabase()
      .prepare(
        "UPDATE reader_feedback SET status=? WHERE id=? AND site_id=? AND (kind=? OR kind=?)",
      )
      .run(status, id, siteId, kinds[0], kinds[1] || kinds[0]);
    if (!changed.changes)
      throw new StudioError(404, "This feedback item could not be updated.");
    return;
  }
  const { rowCount } = await neonPool().query(
    `UPDATE public.studio_feedback f SET status=$1 FROM public.studio_sites s
      WHERE s.owner_id=$2 AND s.id=$3 AND f.site_id=s.id AND f.id=$4::uuid AND f.kind=ANY($5::text[])`,
    [status, session.user.id, siteId, id, kinds],
  );
  if (!rowCount)
    throw new StudioError(404, "This feedback item could not be updated.");
}
