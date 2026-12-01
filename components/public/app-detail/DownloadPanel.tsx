"use client";
import { useCallback, useState } from "react";
import { Download, ExternalLink, ShieldCheck } from "lucide-react";
import {
  catalogDownloadUrl,
  requiresDownloadGate,
} from "@/lib/catalog-shortlinks";
import { Countdown } from "./Countdown";
import type { AppLink, AppfireOptions, Site } from "@/lib/types";

export function DownloadPanel({
  site,
  links,
  options,
  mode,
  preview = false,
}: {
  site: Site;
  links: AppLink[];
  options: AppfireOptions;
  mode: AppfireOptions["downloadMode"];
  preview?: boolean;
}) {
  const [unlocked, setUnlocked] = useState(mode !== "double");
  const [ready, setReady] = useState(!options.downloadDelay);
  const [selected, setSelected] = useState<number | null>(null);
  const [allowed, setAllowed] = useState(false);
  const complete = useCallback(() => setReady(true), []);
  const current = selected === null ? undefined : links[selected];
  const target = current && catalogDownloadUrl(site, current.url);
  const allow = useCallback(() => {
    setAllowed(true);
    if (target && !preview) window.location.assign(target);
  }, [preview, target]);
  if (!links.length) return null;
  return (
    <div className="appfire-download-panel">
      {!unlocked ? (
        <button className="appfire-action" onClick={() => setUnlocked(true)}>
          Continue to download links
        </button>
      ) : !ready ? (
        <Countdown
          seconds={options.downloadDelay}
          onDone={complete}
          ring={options.timerStyle === "ring"}
        />
      ) : (
        <div className={"appfire-file-links " + options.downloadStyle}>
          {links.map((link, i) =>
            options.redirectDelay > 0 && !(selected === i && allowed) ? (
              <div key={link.url + i}>
                {selected === i ? (
                  <Countdown
                    redirect={!preview}
                    seconds={options.redirectDelay}
                    onDone={allow}
                    ring={options.timerStyle === "ring"}
                  />
                ) : (
                  <button
                    className="appfire-action"
                    onClick={() => {
                      setSelected(i);
                      setAllowed(false);
                    }}
                  >
                    <Download size={16} />
                    {link.label}
                  </button>
                )}
              </div>
            ) : (
              <div className="appfire-file-choice" key={link.url + i}>
                <a
                  className="appfire-action"
                  href={catalogDownloadUrl(site, link.url)}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <Download size={16} />
                  {link.label}
                  <ExternalLink size={13} />
                </a>
                {options.publishing?.shortLinks &&
                  options.publishing.showOriginal &&
                  !requiresDownloadGate(site) && (
                    <a
                      href={link.url}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Original link
                    </a>
                  )}
              </div>
            ),
          )}
        </div>
      )}
      {options.verifiedText && (
        <div
          className={
            "appfire-verification" + (options.verifiedCenter ? " center" : "")
          }
        >
          <ShieldCheck size={16} />
          {options.verifiedText}
        </div>
      )}
    </div>
  );
}
