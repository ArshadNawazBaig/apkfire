import type { AdminAccessUser, Entry, Site, Workspace } from "./types";
import type { MediaUploadContext } from "./media-context";
import type { WorkspaceChange } from "./workspace-changes";

async function workspaceRequest<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    cache: "no-store",
    credentials: "same-origin",
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data)
    throw new Error(
      data?.error || "The workspace could not be loaded. Please try again.",
    );
  return data as T;
}

const preference = { Prefer: "return=changes" };
type SavedSite = Extract<WorkspaceChange, { action: "saveSite" }>;
type SavedEntry = Extract<WorkspaceChange, { action: "saveEntry" }>;
type SavedMedia = Extract<WorkspaceChange, { action: "saveMedia" }>;

function change<T extends WorkspaceChange = WorkspaceChange>(body: Record<string, unknown>) {
  return workspaceRequest<T>("/api/workspace", {
    method: "POST",
    headers: { ...preference, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export function loadWorkspace() {
  return workspaceRequest<Workspace>("/api/workspace");
}

export function loadAdminUsers(signal: AbortSignal) {
  return workspaceRequest<{ users: AdminAccessUser[] }>("/api/admin-users", { signal });
}

export type AccessAction = "approve" | "disable" | "enable";

export function updateAdminAccess(action: AccessAction, email: string) {
  return workspaceRequest<{ users: AdminAccessUser[] }>("/api/admin-users", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, email }),
  });
}

export function saveSite(site: Site, expectedRevision?: string | null, seedDemo?: true) {
  return change<SavedSite>({ action: "saveSite", site, expectedRevision, seedDemo });
}

export function deleteSite(siteId: string, expectedRevision: string | null) {
  return change({ action: "deleteSite", siteId, expectedRevision });
}

export function saveEntry(
  siteId: string,
  entry: Entry,
  expectedUpdatedAt?: string,
) {
  return change<SavedEntry>({ action: "saveEntry", siteId, entry, expectedUpdatedAt: expectedUpdatedAt ?? null });
}

export function deleteEntry(siteId: string, id: string, expectedUpdatedAt: string) {
  return change({ action: "deleteEntry", siteId, id, expectedUpdatedAt });
}

export function updateMedia(siteId: string, id: string, alt: string) {
  return change<SavedMedia>({ action: "updateMedia", siteId, id, alt });
}

export function deleteMedia(siteId: string, id: string) {
  return change({ action: "deleteMedia", siteId, id });
}

export function uploadMedia(siteId: string, file: File, alt = "", context?: MediaUploadContext) {
  const form = new FormData();
  form.set("siteId", siteId);
  form.set("file", file);
  form.set("alt", alt);
  if (context) form.set("context", JSON.stringify(context));
  return workspaceRequest<SavedMedia>("/api/media", {
    method: "POST",
    headers: preference,
    body: form,
  });
}
