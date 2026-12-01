export type FeedbackKind = "comment" | "report";
export type FeedbackStatus = "pending" | "approved" | "dismissed" | "resolved";

export interface FeedbackSubmission {
  siteId: string;
  entryId: string;
  kind: FeedbackKind;
  name: string;
  email?: string;
  message: string;
}

export interface PublicComment {
  id: string;
  name: string;
  message: string;
  createdAt: string;
}

export interface FeedbackItem extends PublicComment {
  siteId: string;
  entryId: string;
  kind: FeedbackKind;
  email: string;
  status: FeedbackStatus;
}
