import type { Block } from "./types";

// US Google Play listing snapshots, 2026-12-01. Canonical source URLs are stored
// in each seeded game block. Prices, releases and ratings can change by region.
export const demoAppDetails: Record<string, Partial<Block>> = {
  "subway-surfers": {
    publisher: "SYBO Games",
    version: "3.72.10",
    android: "7.0+",
    installs: "1B+",
    price: "Free",
    rating: 4.6,
    ratingCount: 41344270,
    releaseDate: "2012-09-20",
    updatedDate: "2026-11-26",
    screenshots: [
      {
        url: "/games/subway-surfers-screen-1.webp",
        alt: "Subway Surfers gameplay screenshot 1 from the official Android listing",
      },
      {
        url: "/games/subway-surfers-screen-2.webp",
        alt: "Subway Surfers gameplay screenshot 2 from the official Android listing",
      },
    ],
  },
  "among-us": {
    publisher: "Innersloth LLC",
    version: "2026.11.3",
    android: "8.0+",
    installs: "500M+",
    price: "Free",
    rating: 3.9,
    ratingCount: 13682413,
    releaseDate: "2018-06-15",
    updatedDate: "2026-10-27",
    screenshots: [
      {
        url: "/games/among-us-screen-1.webp",
        alt: "Among Us gameplay screenshot 1 from the official Android listing",
      },
      {
        url: "/games/among-us-screen-2.webp",
        alt: "Among Us gameplay screenshot 2 from the official Android listing",
      },
    ],
  },
  minecraft: {
    publisher: "Mojang",
    version: "1.26.66.1",
    android: "8.0+",
    installs: "100M+",
    price: "US $6.99",
    rating: 4.3,
    ratingCount: 5899123,
    releaseDate: "2011-08-15",
    updatedDate: "2026-11-18",
    screenshots: [
      {
        url: "/games/minecraft-screen-1.webp",
        alt: "Minecraft gameplay screenshot 1 from the official Android listing",
      },
      {
        url: "/games/minecraft-screen-2.webp",
        alt: "Minecraft gameplay screenshot 2 from the official Android listing",
      },
    ],
  },
  "brawl-stars": {
    publisher: "Supercell",
    version: "70.888",
    android: "7.0+",
    installs: "500M+",
    price: "Free",
    rating: 4.2,
    ratingCount: 26188427,
    releaseDate: "2018-12-12",
    updatedDate: "2026-11-20",
    screenshots: [
      {
        url: "/games/brawl-stars-screen-1.webp",
        alt: "Brawl Stars gameplay screenshot 1 from the official Android listing",
      },
      {
        url: "/games/brawl-stars-screen-2.webp",
        alt: "Brawl Stars gameplay screenshot 2 from the official Android listing",
      },
    ],
  },
  "genshin-impact": {
    publisher: "COGNOSPHERE PTE. LTD.",
    version: "7.2.0_48751704_49008628",
    android: "6.0+",
    installs: "100M+",
    price: "Free",
    rating: 3.3,
    ratingCount: 5252133,
    releaseDate: "2020-09-26",
    updatedDate: "2026-11-11",
    screenshots: [
      {
        url: "/games/genshin-impact-screen-1.webp",
        alt: "Genshin Impact gameplay screenshot 1 from the official Android listing",
      },
      {
        url: "/games/genshin-impact-screen-2.webp",
        alt: "Genshin Impact gameplay screenshot 2 from the official Android listing",
      },
    ],
  },
  "stardew-valley": {
    publisher: "ConcernedApe",
    version: "1.6.15.3",
    android: "5.0+",
    installs: "5M+",
    price: "US $2.50",
    rating: 4.6,
    ratingCount: 204335,
    releaseDate: "2019-03-13",
    updatedDate: "2026-06-27",
    screenshots: [
      {
        url: "/games/stardew-valley-screen-1.webp",
        alt: "Stardew Valley gameplay screenshot 1 from the official Android listing",
      },
      {
        url: "/games/stardew-valley-screen-2.webp",
        alt: "Stardew Valley gameplay screenshot 2 from the official Android listing",
      },
    ],
  },
};
