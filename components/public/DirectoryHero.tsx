"use client";
import { useEffect, useState } from "react";
import { ThemeIcon } from "./ThemeIcon";
import { ReaderImage } from "./ReaderImage";
import { getAppfireOptions } from "@/lib/theme-defaults";
import { themeSectionEnabled } from "@/lib/theme-sections";
import type { Site, SocialNetwork } from "@/lib/types";
import { DirectorySearch } from "./DirectorySearch";
import type { LocalNavigation } from "./DirectoryLinks";
import type { DirectoryTarget, EntrySummary } from "./paths";

const socials: { name: SocialNetwork; label: string }[] = [
  { name: "facebook", label: "Facebook" },
  { name: "x", label: "X" },
  { name: "instagram", label: "Instagram" },
  { name: "youtube", label: "YouTube" },
  { name: "pinterest", label: "Pinterest" },
  { name: "telegram", label: "Telegram" },
];
function SocialIcon({ name }: { name: SocialNetwork }) {
  const icon = {
    facebook: "facebook-f",
    x: "x-twitter",
    instagram: "instagram",
    youtube: "youtube",
    pinterest: "pinterest",
    telegram: "telegram",
  }[name];
  return <ThemeIcon name={"brand:" + icon} />;
}
export function SocialLinks({ site }: { site: Site }) {
  const options = getAppfireOptions(site.theme),
    active = socials.filter((s) => options.social[s.name]);
  return (
    active.length > 0 && (
      <nav className="ap-socials" aria-label={site.name + " social profiles"}>
        {active.map((s) => (
          <a
            key={s.name}
            data-network={s.name}
            href={options.social[s.name]}
            aria-label={s.label}
            target="_blank"
            rel="noopener noreferrer"
          >
            <SocialIcon name={s.name} />
          </a>
        ))}
      </nav>
    )
  );
}

export function DirectoryHero({
  site,
  entries,
  searchTarget,
  navigate,
  secondary = false,
}: {
  site: Site;
  entries: EntrySummary[] | null;
  searchTarget: DirectoryTarget;
  navigate?: LocalNavigation;
  secondary?: boolean;
}) {
  const options = getAppfireOptions(site.theme),
    covers = options.covers.filter(Boolean).slice(0, 5),
    identity = covers.join("|");
  const [index, setIndex] = useState(0);
  useEffect(() => {
    if (site.readerCover === undefined && covers.length > 1)
      setIndex(Math.floor(Math.random() * covers.length));
  }, [identity, covers.length, site.readerCover]);
  const Heading = secondary ? "h2" : "h1";
  return (
    <section className="ap-hero">
      {covers.length > 0 && (
        <div className="ap-hero-media">
          <ReaderImage
            variant="cover"
            sizes="100vw"
            className="ap-hero-cover"
            src={site.readerCover || covers[index] || covers[0]}
            alt=""
            fetchPriority="high"
          />
        </div>
      )}
      <div className="ap-hero-shade" />
      <div className="ap-hero-inner">
        <Heading>{site.theme.heroTitle || site.name}</Heading>
        {site.theme.heroSubtitle && <p>{site.theme.heroSubtitle}</p>}
        {entries !== null && !options.headerSearch && themeSectionEnabled(options, "search") && (
          <DirectorySearch
            site={site}
            entries={entries}
            searchTarget={searchTarget}
            navigate={navigate}
            large
          />
        )}
        <SocialLinks site={site} />
      </div>
    </section>
  );
}
