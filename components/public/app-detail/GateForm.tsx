"use client";
import { useState, type FormEvent } from "react";
import "@/styles/download-gate.css";
export function GateForm({
  site,
  destination,
  siteKey,
}: {
  site: string;
  destination: string;
  siteKey: string;
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const data = new FormData(event.currentTarget);
    const token = data.get("g-recaptcha-response");
    if (!token) {
      setError("Complete the verification below.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const response = await fetch(
        "/gate/" +
          encodeURIComponent(site) +
          "/" +
          encodeURIComponent(destination) +
          "/verify",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token }),
        }
      );
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Verification failed.");
      location.assign(result.url);
    } catch (err) {
      setError((err as Error).message);
      (window.grecaptcha as unknown as { reset?: () => void })?.reset?.();
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit}>
      <p>Complete the check to continue to the download host.</p>
      <div className="g-recaptcha" data-size="compact" data-sitekey={siteKey} />
      {error && <p role="alert">{error}</p>}
      <button type="submit" disabled={busy}>
        {busy ? "Verifying…" : "Continue to download"}
      </button>
    </form>
  );
}
