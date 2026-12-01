import { z } from "zod";
import { domainSettings, domainSetup } from "@/lib/domain-config";
import { verifyDns } from "@/lib/domain-dns";
import { maxAdditionalRecords } from "@/lib/domain-types";
import {
  finishDomainCheck,
  getSiteDomain,
  removeSiteDomain,
  saveSiteDomain,
} from "@/lib/domain-store";
import { idSchema } from "@/lib/field-validation";
import {
  appOrigin,
  authorizeRequest,
  errorResponse,
  privateHeaders,
  readLimited,
  StudioError,
} from "@/lib/server-config";
import { writerSession } from "@/lib/workspace";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const version = z.uuid();
const routeFields = {
  hostname: z.string().trim().min(1).max(512),
  recordType: z.enum(["A", "AAAA", "CNAME"]),
  recordValue: z.string().trim().max(512),
};
const changeSchema = z.discriminatedUnion("action", [
  z
    .object({
      action: z.literal("save"),
      siteId: idSchema,
      expectedRevision: version.nullable(),
      ...routeFields,
      additionalRecords: z.array(z.object({
        type: z.enum(["A", "AAAA"]),
        value: z.string().trim().min(1).max(45),
      }).strict()).max(maxAdditionalRecords).optional(),
      redirect: z.object(routeFields).strict().nullable().optional(),
    })
    .strict(),
  z
    .object({
      action: z.literal("verify"),
      siteId: idSchema,
      expectedRevision: version,
    })
    .strict(),
  z
    .object({
      action: z.literal("disconnect"),
      siteId: idSchema,
      expectedRevision: version,
    })
    .strict(),
]);

export async function GET(request: Request) {
  try {
    authorizeRequest(request);
    const session = await writerSession();
    const siteId = idSchema.parse(
      new URL(request.url).searchParams.get("siteId"),
    );
    const binding = await getSiteDomain(session, siteId);
    return Response.json(
      domainSetup(binding, session ? "connected" : "local"),
      { headers: privateHeaders },
    );
  } catch (error) {
    return errorResponse(error, "/api/domains");
  }
}

export async function POST(request: Request) {
  try {
    authorizeRequest(request, true);
    const session = await writerSession();
    if (
      request.headers.get("content-type")?.split(";")[0] !== "application/json"
    )
      throw new StudioError(415, "Send the domain settings as JSON.");
    const bytes = await readLimited(request, 4096);
    let input: unknown;
    try {
      input = JSON.parse(bytes.toString("utf8"));
    } catch {
      throw new StudioError(400, "The domain settings could not be read.");
    }
    const change = changeSchema.parse(input);
    const { siteId, expectedRevision } = change;
    const mode = session ? "connected" : "local";
    if (change.action === "save") {
      const settings = domainSettings(change, appOrigin(request));
      const binding = await saveSiteDomain(
        session,
        siteId,
        settings,
        expectedRevision,
      );
      return Response.json(domainSetup(binding, mode), {
        headers: privateHeaders,
      });
    }
    if (change.action === "disconnect") {
      await removeSiteDomain(session, siteId, change.expectedRevision);
      return Response.json(domainSetup(null, mode), {
        headers: privateHeaders,
      });
    }
    const binding = await getSiteDomain(session, siteId);
    if (!binding || binding.revision !== expectedRevision)
      throw new StudioError(
        409,
        "Domain settings changed. Reload the settings and check again.",
      );
    const normalized = domainSettings(binding, appOrigin(request));
    const checks = await verifyDns({ ...binding, ...normalized });
    const verified = checks.ownership === "match" && checks.traffic === "match";
    const definitiveFailure = [checks.ownership, checks.traffic].some(
      (result) =>
        result === "missing" ||
        result === "mismatch" ||
        result === "unconfigured",
    );
    // Resolver outages are inconclusive. Keep the last verified mapping available.
    const updated =
      verified || definitiveFailure
        ? await finishDomainCheck(session, siteId, binding, verified)
        : await getSiteDomain(session, siteId);
    if (
      !updated ||
      (!verified && !definitiveFailure && updated.revision !== binding.revision)
    )
      throw new StudioError(
        409,
        "Domain settings changed during the check. Reload and try again.",
      );
    return Response.json(domainSetup(updated, mode, checks), {
      headers: privateHeaders,
    });
  } catch (error) {
    return errorResponse(error, "/api/domains");
  }
}
