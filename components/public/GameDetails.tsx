import type { Block } from "@/lib/types";
import { gamePageAddress } from "@/lib/game-website";
import { ExternalLink, Gamepad2 } from "lucide-react";

export function gameStoreUrl(value?: string) {
  const website = gamePageAddress(value);
  return website ? new URL(website) : null;
}

export function GameDetails({ block }: { block: Block }) {
  const store = gameStoreUrl(block.storeUrl);
  const facts = [
    ["Publisher", block.publisher],
    ["Version", block.version],
    ["Android requirement", block.android],
  ].filter(([, value]) => value?.trim());
  if (!block.text.trim() && !store && !facts.length) return null;
  return (
    <section
      className="arc-game-details"
      aria-label={
        block.text ? `Game details for ${block.text}` : "Game details"
      }
    >
      <div className="arc-details-title">
        <span>
          <Gamepad2 aria-hidden size={22} />
        </span>
        <div>
          <small>Android game</small>
          <h2>{block.text.trim() || "Game details"}</h2>
        </div>
      </div>
      {facts.length > 0 && (
        <dl>
          {facts.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      )}
      {store && (
        <a
          className="arc-store-link"
          href={store.href}
          target="_blank"
          rel="noopener noreferrer"
        >
          {store.hostname === "play.google.com"
            ? "View on Google Play"
            : "Get the game from the publisher"}
          <ExternalLink size={14} aria-hidden />
        </a>
      )}
    </section>
  );
}
