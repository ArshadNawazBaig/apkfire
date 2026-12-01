"use client";
import { useEffect, useRef, useState } from "react";
import type { Block } from "@/lib/types";

interface Props {
  game: Block;
  siteId: string;
  entryId: string;
  interactive: boolean;
}
interface Totals {
  points: number;
  votes: number;
}
const empty: Totals = { points: 0, votes: 0 };
export function AppRating({ game, siteId, entryId, interactive }: Props) {
  const [totals, setTotals] = useState<Totals>(empty);
  const [hover, setHover] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const initialRead = useRef<AbortController | null>(null);
  const baseVotes = game.rating === undefined ? 0 : (game.ratingCount ?? 0);
  const votes = baseVotes + totals.votes;
  const score = votes
    ? ((game.rating ?? 0) * baseVotes + totals.points) / votes
    : (game.rating ?? 0);
  useEffect(() => {
    if (!interactive) return;
    const cancel = new AbortController();
    initialRead.current = cancel;
    fetch("/api/feedback/rating?" + new URLSearchParams({ siteId, entryId }), {
      signal: cancel.signal,
      cache: "no-store",
    })
      .then(async (response) => {
        if (response.ok) {
          const data = await response.json();
          if (!cancel.signal.aborted) setTotals(data);
        }
      })
      .catch(() => {});
    return () => cancel.abort();
  }, [siteId, entryId, interactive]);
  async function send(stars: number) {
    if (busy) return;
    initialRead.current?.abort();
    setBusy(true);
    try {
      const response = await fetch("/api/feedback/rating", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ siteId, entryId, stars }),
      });
      const answer = await response.json();
      if (!response.ok)
        throw new Error(answer.error || "Your vote could not be saved.");
      setTotals(answer);
      setMessage("Your rating: " + stars + "/5");
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Your vote could not be saved.",
      );
    } finally {
      setBusy(false);
      setHover(null);
    }
  }
  if (!interactive && game.rating === undefined) return null;
  return (
    <div className="appfire-rating">
      <div>
        <span className="appfire-star-meter" onMouseLeave={() => setHover(null)}>
          <span aria-hidden>★★★★★</span>
          <i aria-hidden style={{ width: (hover ?? score) * 20 + "%" }}>
            ★★★★★
          </i>
          {interactive && (
            <span
              className="appfire-vote-buttons"
              role="group"
              aria-label="Rate this app"
            >
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  aria-label={"Rate " + n + " out of 5"}
                  disabled={busy}
                  onMouseEnter={() => setHover(n)}
                  onFocus={() => setHover(n)}
                  onBlur={() => setHover(null)}
                  onClick={() => send(n)}
                />
              ))}
            </span>
          )}
        </span>{" "}
        <b>{score.toFixed(1)}</b>/5
      </div>
      <small>Votes: {votes.toLocaleString("en-US")}</small>
      {message && (
        <span className="appfire-vote-result" role="status">
          {message}
        </span>
      )}
    </div>
  );
}
