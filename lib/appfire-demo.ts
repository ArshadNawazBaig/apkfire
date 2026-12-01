import type { Entry, MediaAsset } from "./types";

// Publisher listings and artwork are bundled for the pristine local demonstration.
// Store ratings are snapshots, not live counters.
const samples = [
  {
    id: "pubg-mobile",
    name: "PUBG MOBILE",
    category: "Action",
    publisher: "Level Infinite",
    rating: 4.3,
    ratingCount: 48873040,
    url: "https://play.google.com/store/apps/details?id=com.tencent.ig",
    icon: "/games/pubg-mobile-icon.webp",
    screen: "/games/pubg-mobile-screen.webp",
    iconSize: 15194,
    screenSize: 95790,
    excerpt:
      "A large-map battle royale for Android, with solo and squad matches.",
    detail:
      "Pick a landing area with enough cover to loot and regroup. Mark a meeting point before your squad leaves the plane, then watch the safe zone as you move.",
    question: "What should a new squad agree on before dropping?",
    answer:
      "Choose a landing point and an alternate meeting spot. A short route everyone understands makes it easier to regroup after an uneven landing.",
  },
  {
    id: "free-fire",
    name: "Free Fire: Storm Arena",
    category: "Action",
    publisher: "GARENA INTERNATIONAL I",
    rating: 4.4,
    ratingCount: 130572157,
    url: "https://play.google.com/store/apps/details?id=com.dts.freefireth",
    icon: "/games/free-fire-icon.webp",
    screen: "/games/free-fire-screen.webp",
    iconSize: 18464,
    screenSize: 75634,
    excerpt:
      "Short battle royale rounds with character abilities and close-range encounters.",
    detail:
      "Take the first few rounds slowly. Use buildings to break sightlines and compare equipment in cover before moving toward the next safe zone.",
    question: "What makes a good early landing spot?",
    answer:
      "Look for accessible buildings and more than one way out. An escape route gives you options if another squad lands nearby.",
  },
  {
    id: "lords-mobile",
    name: "Lords Mobile: Kingdom Wars",
    category: "Strategy",
    publisher: "IGG.COM",
    rating: 4.5,
    ratingCount: 9180935,
    url: "https://play.google.com/store/apps/details?id=com.igg.android.lordsmobile",
    icon: "/games/lords-mobile-icon.webp",
    screen: "/games/lords-mobile-screen.webp",
    iconSize: 15114,
    screenSize: 64846,
    excerpt:
      "A kingdom-building strategy game with heroes, guilds and army management.",
    detail:
      "Keep construction and research moving while planning the resources needed for your next upgrade. Talk to your guild before committing a large force to a shared target.",
    question: "What should you check before an upgrade?",
    answer:
      "Check both the resource cost and the building prerequisites. This helps you avoid leaving builders idle while waiting for supplies.",
  },
  {
    id: "plants-vs-zombies",
    name: "Plants vs. Zombies™",
    category: "Strategy",
    publisher: "ELECTRONIC ARTS",
    rating: 3.6,
    ratingCount: 5689724,
    url: "https://play.google.com/store/apps/details?id=com.ea.game.pvzfree_row",
    icon: "/games/plants-vs-zombies-icon.webp",
    screen: "/games/plants-vs-zombies-screen.webp",
    iconSize: 16896,
    screenSize: 76952,
    excerpt:
      "Build a lane-by-lane defense with sun-producing plants, blockers and ranged attackers.",
    detail:
      "Start with a steady source of sun. Place damage dealers in the rear, then put defensive plants in front of the lanes taking the most pressure.",
    question: "Where should defensive plants go?",
    answer:
      "Put them between approaching zombies and your damage dealers. The extra time helps ranged plants clear the lane.",
  },
  {
    id: "hill-climb-racing",
    name: "Hill Climb Racing",
    category: "Racing",
    publisher: "Fingersoft",
    rating: 4.3,
    ratingCount: 10522226,
    url: "https://play.google.com/store/apps/details?id=com.fingersoft.hillclimb",
    icon: "/games/hill-climb-racing-icon.webp",
    screen: "/games/hill-climb-racing-screen.webp",
    iconSize: 12310,
    screenSize: 33200,
    excerpt:
      "A side-scrolling driving game about throttle control, fuel and rough terrain.",
    detail:
      "Ease off the accelerator before steep crests. A controlled landing makes it easier to keep traction and reach the next fuel can.",
    question: "How can beginners keep a vehicle stable?",
    answer:
      "Use small inputs and watch the angle of the vehicle while it is airborne. Landing upright is more useful than carrying extra speed into rough ground.",
  },
  {
    id: "pokemon-go",
    name: "Pokémon GO",
    category: "Adventure",
    publisher: "Scopely Explore, Inc.",
    rating: 3.5,
    ratingCount: 15359460,
    url: "https://play.google.com/store/apps/details?id=com.nianticlabs.pokemongo",
    icon: "/games/pokemon-go-icon.webp",
    screen: "/games/pokemon-go-screen.webp",
    iconSize: 9410,
    screenSize: 163532,
    excerpt:
      "A location-based game for exploring, catching Pokémon and exchanging gifts.",
    detail:
      "Check nearby PokéStops before setting off and leave room in your item bag. Start with a familiar public walking route where you can stop safely.",
    question: "What is a practical first outing?",
    answer:
      "Pick a short route with a few nearby PokéStops. Stop walking before using menus or attempting a catch.",
  },
] as const;

const siteId = "apk-arcade";
function sampleDate(index: number) {
  return new Date(Date.UTC(2026, 10, 19 - index, 10)).toISOString();
}
export function extraDemoEntries(): Entry[] {
  return samples.map((s, index) => {
    const date = sampleDate(index);
    return {
      id: "appfire-" + s.id,
      siteId,
      type: "post",
      postKind: "app",
      title: s.name,
      slug: s.id,
      excerpt: s.excerpt,
      status: "published",
      category: s.category,
      coverImage: s.icon,
      author: "APK Arcade Editors",
      createdAt: date,
      publishedAt: date,
      updatedAt: date,
      seo: {
        title: s.name + " for Android · APK Arcade",
        description: s.excerpt,
        canonical: "",
        noindex: false,
      },
      blocks: [
        {
          id: "app",
          type: "game",
          text: s.name,
          storeUrl: s.url,
          publisher: s.publisher,
          rating: s.rating,
          ratingCount: s.ratingCount,
          screenshots: [
            { url: s.screen, alt: s.name + " publisher screenshot" },
          ],
        },
        { id: "overview", type: "paragraph", text: s.excerpt },
        {
          id: "getting-started",
          type: "heading",
          level: 2,
          text: "Getting started",
        },
        { id: "first-session", type: "paragraph", text: s.detail },
        { id: "answer", type: "faq", text: s.question, answer: s.answer },
        {
          id: "source",
          type: "paragraph",
          text: "[Official Android listing](" + s.url + ")",
        },
      ],
    };
  });
}
export function extraDemoMedia(): MediaAsset[] {
  return samples.flatMap((s, index) => [
    {
      id: "art-" + s.id + "-icon",
      siteId,
      name: s.id + "-icon.webp",
      alt: s.name + " icon",
      url: s.icon,
      size: s.iconSize,
      createdAt: sampleDate(index),
    },
    {
      id: "art-" + s.id + "-screen",
      siteId,
      name: s.id + "-screen.webp",
      alt: s.name + " publisher screenshot",
      url: s.screen,
      size: s.screenSize,
      createdAt: sampleDate(index),
    },
  ]);
}
