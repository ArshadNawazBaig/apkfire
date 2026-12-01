"use client";
import { useLayoutEffect, useRef, useState } from "react";
import type { Entry, Site } from "@/lib/types";
import {
  summarizeEntry,
  type EntrySummary,
  type DirectoryTarget,
} from "./paths";
import { GameDirectory } from "./GameDirectory";
import { ArticlePage } from "./ArticlePage";
import { entryPageApps } from "./entry-page-apps";

export type PreviewDevice = "desktop" | "tablet" | "mobile";

export function ThemePreview({
  site,
  entries,
  initialEntryId = null,
  device,
}: {
  site: Site;
  entries: Entry[];
  initialEntryId?: string | null;
  device?: PreviewDevice;
}) {
  const [entryId, setEntryId] = useState<string | null>(initialEntryId),
    [target, setTarget] = useState<DirectoryTarget>({});
  const frame = useRef<HTMLDivElement>(null);
  const [scaledSize, setScaledSize] = useState<{
    width: number;
    zoom: number;
  }>();
  useLayoutEffect(() => {
    const surface = frame.current;
    if (!surface || !device || device === "mobile") return;
    const resize = () => {
      const available = surface.clientWidth;
      if (!available) return;
      // Container queries use the simulated layout width before scaling the preview to fit.
      const width = device === "tablet" ? 768 : Math.max(1280, available);
      const zoom = available / width;
      setScaledSize((current) =>
        current?.width === width && current.zoom === zoom
          ? current
          : { width, zoom },
      );
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(surface);
    return () => observer.disconnect();
  }, [device]);
  const published = entries.filter(
      (e) => e.siteId === site.id && e.status === "published",
    ),
    summaries = published.map(summarizeEntry);
  const active = entries.find(
    (e) =>
      e.siteId === site.id &&
      e.id === entryId &&
      (e.status === "published" || e.id === initialEntryId),
  );
  const source = target.q && target.from
    ? published.find((entry) => entry.slug === target.from)
    : undefined;
  const entrySearchApps = source && target.view !== "gate"
    ? entryPageApps(site, source, summaries, target.view ?? "entry")
    : undefined;
  function navigate(
    entry: EntrySummary | null,
    location: DirectoryTarget = {},
  ) {
    setEntryId(entry?.id ?? null);
    setTarget(location);
  }
  return (
    <div ref={frame}>
      <div style={device === "desktop" || device === "tablet" ? scaledSize : undefined}>
        {active ? (
          <ArticlePage
            key={active.id}
            site={site}
            entry={active}
            entries={summaries}
            navigate={navigate}
            compact
          />
        ) : (
          <GameDirectory
            key={site.id + JSON.stringify(target)}
            site={site}
            entries={summaries}
            navigate={navigate}
            initialTarget={target}
            entrySearchApps={entrySearchApps}
            compact
          />
        )}
      </div>
    </div>
  );
}
