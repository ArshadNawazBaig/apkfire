"use client";

import { useEffect, useState } from "react";
import { Check, ChevronLeft, ChevronRight, RefreshCw, X } from "lucide-react";
import type { Entry } from "@/lib/types";
import {
  listFeedback,
  moderateFeedback,
  type FeedbackItem,
  type FeedbackStatus,
} from "@/lib/feedback-client";
import styles from "./feedback.module.css";

export function FeedbackInbox({
  siteId,
  entries,
}: {
  siteId: string;
  entries: Entry[];
}) {
  const [items, setItems] = useState<FeedbackItem[]>([]);
  const [page, setPage] = useState(1);
  const [working, setWorking] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let current = true;
    setLoading(true);
    setError("");
    listFeedback(siteId, page)
      .then((data) => {
        if (current) setItems(data);
      })
      .catch((e) => {
        if (current) setError((e as Error).message);
      })
      .finally(() => {
        if (current) setLoading(false);
      });
    return () => {
      current = false;
    };
  }, [siteId, page, revision]);
  async function review(
    item: FeedbackItem,
    status: Exclude<FeedbackStatus, "pending">,
  ) {
    setWorking(item.id);
    setError("");
    try {
      setItems(await moderateFeedback(siteId, item.id, status, page));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setWorking("");
    }
  }
  return (
    <section aria-label="Feedback inbox" className={styles.inbox}>
      <header>
        <div>
          <h3>Feedback inbox</h3>
          <p>Review reader comments and private reports.</p>
        </div>
        <button
          type="button"
          className="cms-icon-btn"
          aria-label="Refresh feedback"
          disabled={loading || Boolean(working)}
          onClick={() => setRevision(revision + 1)}
        >
          <RefreshCw size={16} />
        </button>
      </header>
      {error && (
        <p role="alert" className="cms-error">
          {error}
        </p>
      )}
      {loading ? (
        <p role="status">Loading feedback…</p>
      ) : !items.length && !error ? (
        <p>No reader feedback on this page.</p>
      ) : (
        <ul>
          {items.map((item) => (
            <li key={item.id}>
              <div className={styles.meta}>
                <b>{item.kind === "comment" ? "Comment" : "Report"}</b>
                <span>{item.status}</span>
                <time dateTime={item.createdAt}>
                  {new Date(item.createdAt).toLocaleDateString()}
                </time>
              </div>
              <strong>
                {entries.find((entry) => entry.id === item.entryId)?.title ||
                  "Entry"}
              </strong>
              <p className={styles.message}>{item.message}</p>
              <small>
                {item.name || "Reader"}
                {item.email ? " · " + item.email : ""}
              </small>
              <div className={styles.actions}>
                {item.kind === "comment" && item.status !== "approved" && (
                  <button
                    type="button"
                    className="cms-btn"
                    disabled={Boolean(working)}
                    onClick={() => review(item, "approved")}
                  >
                    <Check size={14} />
                    Approve
                  </button>
                )}
                {item.kind === "report" && item.status !== "resolved" && (
                  <button
                    type="button"
                    className="cms-btn"
                    disabled={Boolean(working)}
                    onClick={() => review(item, "resolved")}
                  >
                    <Check size={14} />
                    Resolve
                  </button>
                )}
                {item.status !== "dismissed" && (
                  <button
                    type="button"
                    className="cms-btn"
                    disabled={Boolean(working)}
                    onClick={() => review(item, "dismissed")}
                  >
                    <X size={14} />
                    {item.status === "approved" ? "Unpublish" : "Dismiss"}
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      {!loading && (page > 1 || items.length >= 30) && (
        <div className={styles.pager}>
          <button
            type="button"
            className="cms-btn"
            aria-label="Previous feedback page"
            disabled={page <= 1 || Boolean(working)}
            onClick={() => setPage(page - 1)}
          >
            <ChevronLeft size={15} />
          </button>
          <span>Page {page}</span>
          <button
            type="button"
            className="cms-btn"
            aria-label="Next feedback page"
            disabled={items.length < 30 || Boolean(working)}
            onClick={() => setPage(page + 1)}
          >
            <ChevronRight size={15} />
          </button>
        </div>
      )}
    </section>
  );
}
