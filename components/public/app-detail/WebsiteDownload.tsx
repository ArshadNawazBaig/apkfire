"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import type { AppfireOptions } from "@/lib/types";
import { ThemeIcon } from "../ThemeIcon";
import { Countdown } from "./Countdown";

type Phase = "availability" | "ready" | "redirect";

function ButtonContents({
  label,
  children,
}: {
  label: string;
  children?: ReactNode;
}) {
  return (
    <>
      <span className="appfire-cta-icon">
        <ThemeIcon name="arrow-up-right-from-square" />
      </span>
      <span className="appfire-download-label">{label}</span>
      {children}
    </>
  );
}

function GameWebsiteLink({ href, label }: { href: string; label: string }) {
  return (
    <a
      className="appfire-action"
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      title="Opens in a new tab"
    >
      <ButtonContents label={label} />
    </a>
  );
}

export function WebsiteDownload({
  label,
  destination,
  countdownPage,
  redirectPage,
  downloadDelay,
  redirectDelay,
  layout,
  startImmediately = false,
  preview,
  ring,
}: {
  label: string;
  destination: string;
  countdownPage: string;
  redirectPage: string;
  downloadDelay: number;
  redirectDelay: number;
  layout: AppfireOptions["downloadStyle"];
  startImmediately?: boolean;
  preview: boolean;
  ring: boolean;
}) {
  const [phase, setPhase] = useState<Phase>(
    downloadDelay > 0
      ? "availability"
      : startImmediately
        ? "redirect"
        : "ready",
  );
  const unlock = useCallback(() => {
    setPhase(startImmediately ? "redirect" : "ready");
  }, [startImmediately]);
  const finish = useCallback(() => {
    setPhase("ready");
    if (startImmediately && !preview) window.location.replace(destination);
  }, [destination, preview, startImmediately]);

  useEffect(() => {
    if (phase !== "redirect") return;
    if (redirectDelay === 0) {
      finish();
      return;
    }
    const stop = () => setPhase("ready");
    window.addEventListener("pagehide", stop);
    return () => window.removeEventListener("pagehide", stop);
  }, [phase, redirectDelay, finish]);

  return (
    <div className={`appfire-website-download appfire-file-links ${layout}`}>
      {phase === "ready" ? (
        preview ? (
          <button
            type="button"
            className="appfire-action"
            onClick={() => {
              if (redirectDelay > 0) setPhase("redirect");
            }}
          >
            <ButtonContents label={label} />
          </button>
        ) : (
          <GameWebsiteLink
            href={redirectDelay > 0 ? redirectPage : destination}
            label={label}
          />
        )
      ) : (
        <span className="appfire-action" aria-disabled="true">
          <ButtonContents label={label}>
            {(phase === "availability" || redirectDelay > 0) && (
              <Countdown
                key={phase}
                seconds={phase === "availability" ? downloadDelay : redirectDelay}
                ring={ring}
                redirect={phase === "redirect"}
                onDone={phase === "availability" ? unlock : finish}
              />
            )}
          </ButtonContents>
        </span>
      )}
      {startImmediately && !preview ? (
        <noscript>
          <meta
            httpEquiv="refresh"
            content={`${downloadDelay + redirectDelay};url=${destination}`}
          />
        </noscript>
      ) : downloadDelay > 0 && !preview ? (
        <noscript>
          <GameWebsiteLink href={countdownPage} label={label} />
        </noscript>
      ) : null}
    </div>
  );
}
