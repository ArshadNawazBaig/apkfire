import type {
  FeedbackItem,
  FeedbackStatus,
  FeedbackSubmission,
  PublicComment,
} from "./feedback-types";
export type {
  FeedbackItem,
  FeedbackStatus,
  FeedbackSubmission,
  PublicComment,
} from "./feedback-types";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...init,
    credentials: "same-origin",
    cache: "no-store",
  });
  const body = await response.json().catch(() => null);
  if (!response.ok || !body)
    throw new Error(
      body?.error || "The request could not be completed. Try again.",
    );
  return body as T;
}
export function listComments(siteId: string, entryId: string) {
  return request<PublicComment[]>(
    "/api/feedback?" + new URLSearchParams({ siteId, entryId }),
  );
}
export async function submitFeedback(
  submission: FeedbackSubmission & {captchaToken?:string},
): Promise<void> {
  await request("/api/feedback", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(submission),
  });
}
export function listFeedback(siteId: string, page = 1) {
  return request<FeedbackItem[]>(
    "/api/feedback/inbox?" +
      new URLSearchParams({ siteId, page: String(page) }),
  );
}
export function moderateFeedback(
  siteId: string,
  id: string,
  status: Exclude<FeedbackStatus, "pending">,
  page = 1,
) {
  return request<FeedbackItem[]>("/api/feedback/inbox", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ siteId, id, status, page }),
  });
}
