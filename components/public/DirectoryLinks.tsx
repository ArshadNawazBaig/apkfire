"use client";
import type { MouseEvent, ReactNode } from "react";
import type { Site } from "@/lib/types";
import {
  directoryPath,
  entryPath,
  type DirectoryTarget,
  type EntrySummary,
} from "./paths";

export type LocalNavigation = (
  entry: EntrySummary | null,
  target?: DirectoryTarget,
) => void;

export function ContentLink({
  site,
  entry,
  navigate,
  children,
  className,
  label,
  title,
}: {
  site: Site;
  entry?: EntrySummary;
  navigate?: LocalNavigation;
  children: ReactNode;
  className?: string;
  label?: string;
  title?: string;
}) {
  function click(event: MouseEvent<HTMLAnchorElement>) {
    if (navigate && !event.metaKey && !event.ctrlKey && !event.shiftKey) {
      event.preventDefault();
      navigate(entry ?? null);
    }
  }
  return (
    <a
      href={entry ? entryPath(site, entry) : directoryPath(site)}
      className={className}
      aria-label={label}
      title={title}
      onClick={navigate ? click : undefined}
    >
      {children}
    </a>
  );
}

export function DirectoryLink({
  site,
  target = {},
  navigate,
  children,
  className,
  current,
  label,
}: {
  site: Site;
  target?: DirectoryTarget;
  navigate?: LocalNavigation;
  children: ReactNode;
  className?: string;
  current?: boolean;
  label?: string;
}) {
  function click(event: MouseEvent<HTMLAnchorElement>) {
    if (navigate && !event.metaKey && !event.ctrlKey && !event.shiftKey) {
      event.preventDefault();
      navigate(null, target);
    }
  }
  return (
    <a
      href={directoryPath(site, target)}
      aria-label={label}
      aria-current={current ? "page" : undefined}
      className={className}
      onClick={navigate ? click : undefined}
    >
      {children}
    </a>
  );
}
