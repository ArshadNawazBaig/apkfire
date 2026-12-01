"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {reportToken} from "@/lib/recaptcha-client";
import { CircleAlert, X } from "lucide-react";
import {
  listComments,
  submitFeedback,
  type PublicComment,
} from "@/lib/feedback-client";
import type { Site, Entry } from "@/lib/types";
import { ArticleBox } from "./ArticleBox";
import { appDate } from "./app-links";

type Context = { site: Site; entry: Entry; preview: boolean };
const reasons = [
  "Download link does not work",
  "A newer version is available",
  "Other issue",
];

function FeedbackForm({
  site,
  entry,
  preview,
  kind,
  askEmail = false,
}: { kind: "report" | "comment"; askEmail?: boolean } & Context) {
  const [busy, setBusy] = useState(false),
    [sent, setSent] = useState(false),
    [error, setError] = useState("");
  const [reason, setReason] = useState(reasons[0]);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (preview || busy) return;
    const form = new FormData(e.currentTarget);
    const details = String(form.get("message") || "").trim();
    const message =
      kind === "report"
        ? [reason, details].filter(Boolean).join(" — ")
        : details;
    setBusy(true);
    setError("");
    try {
      await submitFeedback({
        captchaToken:kind==="report"&&site.theme.appfire?.publishing?.recaptchaReports?await reportToken():undefined,
        siteId: site.id,
        entryId: entry.id,
        kind,
        name: String(form.get("name") || "").trim(),
        message,
        email: String(form.get("email") || "").trim(),
      });
      setSent(true);
    } catch (issue) {
      setError(issue instanceof Error ? issue.message : "Please try again.");
    } finally {
      setBusy(false);
    }
  }
  if (sent)
    return (
      <p role="status">
        {kind === "report"
          ? "Your report has been sent to the site editor."
          : "Your comment was submitted for review."}
      </p>
    );
  return (
    <form className="appfire-feedback-form" onSubmit={submit}>
      {kind === "report" ? (
        <fieldset>
          <legend>Reason</legend>
          {reasons.map((r) => (
            <label className="appfire-radio" key={r}>
              <input
                type="radio"
                name="reason"
                value={r}
                checked={r === reason}
                onChange={() => setReason(r)}
              />
              {r}
            </label>
          ))}
        </fieldset>
      ) : (
        <label>
          Name
          <input
            name="name"
            autoComplete="given-name"
            maxLength={80}
            required
          />
        </label>
      )}
      {askEmail && (
        <label>
          Email
          <input
            name="email"
            type="email"
            autoComplete="email"
            maxLength={254}
            required
          />
        </label>
      )}
      <label>
        {kind === "report" ? "Details" : "Comment"}
        <textarea
          name="message"
          rows={kind === "report" ? 3 : 4}
          maxLength={kind === "report" ? 1900 : 2000}
          required={kind === "comment" || reason === reasons[2]}
        />
      </label>
      {error && <p role="alert">{error}</p>}
      <div>
        <button
          className="appfire-action"
          type="submit"
          disabled={busy || preview}
        >
          {busy
            ? "Sending…"
            : kind === "report"
              ? "Send report"
              : "Post comment"}
        </button>
        {preview && (
          <small>Submission is disabled in the editor preview.</small>
        )}
      </div>
    </form>
  );
}
export function ReportApp({
  site,
  entry,
  preview,
  askEmail,
}: { askEmail: boolean } & Context) {
  const [open, setOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (open) dialog.current?.showModal();
  }, [open]);
  return (
    <>
      <button className="appfire-report-button" onClick={() => setOpen(true)}>
        <CircleAlert size={14} />
        Report
      </button>
      {open && (
        <dialog
          className="appfire-feedback-dialog"
          ref={dialog}
          aria-label="Report this app"
          onCancel={() => setOpen(false)}
        >
          <header>
            <h2>Report this app</h2>
            <button aria-label="Close report" onClick={() => setOpen(false)}>
              <X size={18} />
            </button>
          </header>
          <FeedbackForm
            site={site}
            entry={entry}
            preview={preview}
            askEmail={askEmail}
            kind="report"
          />
        </dialog>
      )}
    </>
  );
}
export function CommentSection({ site, entry, preview }: Context) {
  const [comments, setComments] = useState<PublicComment[]>([]),
    [error, setError] = useState(""),
    [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (preview) return;
    let active = true;
    listComments(site.id, entry.id)
      .then((items) => {
        if (active) {
          setComments(items);
          setError("");
        }
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, [site.id, entry.id, preview, attempt]);
  return (
    <ArticleBox id="reader-comments" title="Comments">
      {error && (
        <p role="alert">
          {error}{" "}
          <button
            className="appfire-read-more"
            onClick={() => setAttempt((n) => n + 1)}
          >
            Try again
          </button>
        </p>
      )}
      {comments.length > 0 && (
        <ol className="appfire-comments">
          {comments.map((c) => (
            <li key={c.id}>
              <strong>{c.name}</strong>{" "}
              <time dateTime={c.createdAt}>{appDate(c.createdAt)}</time>
              <p>{c.message}</p>
            </li>
          ))}
        </ol>
      )}
      <h3>Leave a comment</h3>
      <FeedbackForm
        site={site}
        entry={entry}
        preview={preview}
        kind="comment"
      />
    </ArticleBox>
  );
}
