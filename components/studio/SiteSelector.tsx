"use client";

import type { Site } from "@/lib/types";
import { Dropdown } from "@/components/ui/Dropdown";
import { SiteIcon } from "./UI";

export function SiteSelector({
  site,
  sites,
  choose,
  add,
}: {
  site: Site;
  sites: Site[];
  choose: (id: string) => void;
  add?: () => void;
}) {
  const addWebsite = ":add-website";
  return (
    <div className="site-selector-wrap">
      <Dropdown
        className="site-selector"
        aria-label={`Active website: ${site.name}`}
        value={site.id}
        onValueChange={(value) => add && value === addWebsite ? add() : choose(value)}
        options={[
          ...sites.map(({ id, name }) => ({ value: id, label: name })),
          ...(add ? [{ value: addWebsite, label: "Add website" }] : []),
        ]}
        triggerContent={
          <>
            <SiteIcon alt={site.id !== "apk-arcade"} />
            <span className="site-selector-text">
              <strong>{site.name}</strong>
              <small>Active website</small>
            </span>
          </>
        }
      />
    </div>
  );
}
