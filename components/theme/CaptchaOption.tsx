"use client";
import { useEffect, useState } from "react";
import { Setting, CheckOption } from "./PanelFields";
interface Status {
  connected: boolean;
  v2: boolean;
  v3: string;
}
export function CaptchaOption({
  version,
  enabled,
  onChange,
}: {
  version: "v2" | "v3";
  enabled: boolean;
  onChange: (enabled: boolean) => void;
}) {
  const [status, setStatus] = useState<Status | null>(null),
    [failed, setFailed] = useState(false);
  useEffect(() => {
    const ac = new AbortController();
    fetch("/api/catalog/providers", { cache: "no-store", signal: ac.signal })
      .then(async (r) => {
        if (!r.ok) throw new Error();
        setStatus(await r.json());
      })
      .catch(() => {
        if (!ac.signal.aborted) setFailed(true);
      });
    return () => ac.abort();
  }, []);
  const ready = Boolean(status?.[version]);
  const label =
    version === "v2"
      ? "Verify before showing download links"
      : "Verify reader reports";
  return (
    <Setting label={"reCAPTCHA " + version}>
      <CheckOption
        label={label}
        checked={enabled}
        onChange={onChange}
        disabled={!ready && !enabled}
      />
      <p className="wp-note">
        {ready
          ? "Google verification is configured for connected public pages."
          : failed
          ? "Could not read verification configuration."
          : !status
          ? "Checking configuration…"
          : !status.connected
          ? "Local mode. Connect Neon and add the matching Google site and secret keys to enable verification."
          : "Register this site with Google and configure RECAPTCHA_" +
            version.toUpperCase() +
            "_SITE_KEY and RECAPTCHA_" +
            version.toUpperCase() +
            "_SECRET_KEY on the server."}
      </p>
    </Setting>
  );
}
