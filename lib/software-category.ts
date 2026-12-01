import type { Block } from "./types";

const gameCategories = new Set([
  "games",
  "action",
  "adventure",
  "arcade",
  "board",
  "card",
  "casino",
  "casual",
  "educational",
  "music games",
  "puzzle",
  "racing",
  "role playing",
  "role-playing",
  "simulation",
  "sports games",
  "strategy",
  "estrategia",
  "survival",
  "trivia",
  "word",
]);
const applications: Record<string, string> = {
  communication: "CommunicationApplication",
  social: "SocialNetworkingApplication",
  education: "EducationalApplication",
  photography: "MultimediaApplication",
  entertainment: "EntertainmentApplication",
  "maps & navigation": "TravelApplication",
  "music & audio": "MultimediaApplication",
  personalization: "UtilitiesApplication",
  "video players & editors": "MultimediaApplication",
  tools: "UtilitiesApplication",
  herramientas: "UtilitiesApplication",
};

export function softwareCategory(block: Block, category: string) {
  const name = category.trim().toLowerCase();
  const game = block.softwareType
    ? block.softwareType === "game"
    : gameCategories.has(name);
  return {
    game,
    category: game
      ? "GameApplication"
      : applications[name] || category || undefined,
  };
}
