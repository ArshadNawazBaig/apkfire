import { canonicalReferenceId, entryWithCurrentArtwork } from "./theme-compatibility";
import type { Block, Entry, MediaAsset, Site, Workspace } from "./types";

import { defaultTheme, normalizeSite } from "./theme-defaults";
import { extraDemoEntries, extraDemoMedia } from "./appfire-demo";
import { demoAppDetails } from "./demo-apps";
import {
  referenceEntries,
  referenceMedia,
  withReferenceGameWebsite,
} from "./appfire-reference-catalog";
import { referenceTheme } from "./appfire-reference-theme";
import { referenceOrder } from "./appfire-reference-order";

const arcade: Site = {
  id: "apk-arcade",
  name: "APK Arcade",
  slug: "apk-arcade",
  domain: "apkarcade.local",
  description:
    "Android game guides, discoveries and practical tips from the APK Arcade editors.",
  theme: defaultTheme(),
};

const journal: Site = {
  ...arcade,
  id: "pixel-journal",
  name: "Pixel Journal",
  slug: "pixel-journal",
  domain: "pixeljournal.local",
  description: "A notebook for players who take the scenic route.",
  theme: {
    ...arcade.theme,
    accent: "#6740a8",
    heroTitle: "Play at your own pace.",
    heroSubtitle:
      "Notes and practical guides for players who enjoy a quieter kind of game.",
    layout: "list",
  },
};

interface Guide {
  game: string;
  id: string;
  title: string;
  category: string;
  excerpt: string;
  status: Entry["status"];
  heading: string;
  detail: string;
  tips: string[];
  question: string;
  answer: string;
  official: string;
  publisher: string;
  androidPackage: string;
}

const guides: Guide[] = [
  {
    publisher: "Mojang",
    androidPackage: "com.mojang.minecraftpe",
    game: "Minecraft",
    id: "minecraft",
    title: "Minecraft: A beginner’s guide to survival",
    category: "Survival",
    status: "published",
    excerpt:
      "A first-day checklist for collecting supplies, building shelter and making it safely through the night.",
    heading: "What should you do on your first day?",
    detail:
      "Start near a patch of trees. Gather logs, craft planks and make a crafting table. A wooden pickaxe lets you collect cobblestone, which you can turn into more durable tools and a furnace.",
    tips: [
      "Gather logs and keep a few spare planks for tools.",
      "Make a small, enclosed shelter before sunset.",
      "Light the inside of your shelter and mark its entrance.",
    ],
    question: "Do you need a bed on the first night?",
    answer:
      "A bed lets you skip the night, but an enclosed and well-lit shelter is enough to wait for daylight.",
    official: "https://www.minecraft.net/en-us/about-minecraft",
  },
  {
    publisher: "COGNOSPHERE PTE. LTD.",
    androidPackage: "com.miHoYo.GenshinImpact",
    game: "Genshin Impact",
    id: "genshin-impact",
    title: "Genshin Impact exploration guide",
    category: "Adventure",
    status: "draft",
    excerpt:
      "Turn a first trip across Teyvat into a route you can return to, with waypoints, pins and a balanced exploration party.",
    heading: "Make a route you can revisit",
    detail:
      "Unlock nearby Teleport Waypoints as you explore. Mark a puzzle when you find it and leave yourself a short note about the element or ability it appears to need.",
    tips: [
      "Activate a Statue of The Seven to reveal its part of the map.",
      "Carry different elements for puzzles.",
      "Watch stamina before starting a climb or crossing water.",
    ],
    question: "What is the easiest way to return to a puzzle?",
    answer:
      "Place a map pin and unlock a nearby waypoint so you can travel back when your party is ready.",
    official: "https://genshin.hoyoverse.com/",
  },
  {
    publisher: "SYBO Games",
    androidPackage: "com.kiloo.subwaysurf",
    game: "Subway Surfers",
    id: "subway-surfers",
    title: "Subway Surfers tips and tricks",
    category: "Arcade",
    status: "published",
    excerpt:
      "Read the track, choose a clean landing and keep a run going when the pace picks up.",
    heading: "Look beyond the next coin",
    detail:
      "Watch the next stretch of track before committing to a jump. Staying in the center lane often gives you two escape routes, especially when trains block your view.",
    tips: [
      "Check your landing lane before jumping.",
      "Use a hoverboard when a busy section starts.",
      "Choose a clear lane even if it means missing a line of coins.",
    ],
    question: "How does a hoverboard help during a run?",
    answer:
      "While active, a hoverboard can absorb a crash, giving you a chance to carry on.",
    official: "https://subwaysurfers.com/",
  },
  {
    publisher: "Supercell",
    androidPackage: "com.supercell.brawlstars",
    game: "Brawl Stars",
    id: "brawl-stars",
    title: "Brawl Stars starter guide",
    category: "Action",
    status: "published",
    excerpt:
      "Learn how to position with your team, manage ammo and play for the objective in your opening matches.",
    heading: "Read the objective first",
    detail:
      "Choose a brawler whose range suits the map, then look for cover near the objective. A teammate contesting a lane is easier to support when you can reach them without crossing open ground.",
    tips: [
      "Save some ammo before entering a fight.",
      "Use cover while your health recovers.",
      "Leave space between teammates so area attacks hit fewer players.",
    ],
    question: "Should beginners use auto-aim?",
    answer:
      "Auto-aim is useful at close range. Aim manually when you need to lead a moving target or fire through an opening.",
    official: "https://supercell.com/en/games/brawlstars/",
  },
  {
    publisher: "ConcernedApe",
    androidPackage: "com.chucklefish.stardewvalley",
    game: "Stardew Valley",
    id: "stardew-valley",
    title: "Stardew Valley: Your first spring",
    category: "Simulation",
    status: "draft",
    excerpt:
      "Settle into a manageable farm routine with time left over to fish, forage and meet your neighbors.",
    heading: "Start with a field you can water",
    detail:
      "A small patch of vegetables leaves energy for exploring. Water your crops at the start of a dry day, then pick a single outing so you have time to walk home.",
    tips: [
      "Keep some wood for a storage chest.",
      "Read the calendar before buying seeds late in spring.",
      "Save a sample of new finds for bundles and gifts.",
    ],
    question: "Do crops need watering on rainy days?",
    answer:
      "Rain waters outdoor crops for you. Use that extra time and energy for fishing, mining or a trip into town.",
    official: "https://www.stardewvalley.net/",
  },
  {
    publisher: "Innersloth LLC",
    androidPackage: "com.innersloth.spacemafia",
    game: "Among Us",
    id: "among-us",
    title: "Among Us crewmate guide",
    category: "Strategy",
    status: "published",
    excerpt:
      "Finish tasks efficiently and give your crew clear, specific information at the next meeting.",
    heading: "Keep track of your route",
    detail:
      "Before starting a task, notice which room you entered and who passed you on the way. At a meeting, share the location and sequence you remember.",
    tips: [
      "Group nearby tasks to reduce backtracking.",
      "Check how many crewmates are responding to a sabotage.",
      "Separate what you saw from what you suspect during meetings.",
    ],
    question: "Can crewmates still help after elimination?",
    answer:
      "Yes. A crewmate ghost can finish assigned tasks and contribute to a task victory.",
    official: "https://www.innersloth.com/games/among-us/",
  },
];

function guideEntry(guide: Guide, index: number): Entry {
  const time = new Date(Date.UTC(2026, 10, 30 - index, 11, 30)).toISOString();
  const blocks: Block[] = [
    {
      id: "game-info",
      type: "game",
      text: guide.game,
      ...demoAppDetails[guide.id],
      storeUrl: `https://play.google.com/store/apps/details?id=${guide.androidPackage}`,
    },
    { id: "intro-heading", type: "heading", level: 2, text: guide.heading },
    { id: "intro", type: "paragraph", text: guide.detail },
    {
      id: "checklist-heading",
      type: "heading",
      level: 2,
      text: "Quick checklist",
    },
    { id: "checklist", type: "list", items: guide.tips, text: "" },
    { id: "question", type: "faq", text: guide.question, answer: guide.answer },
    {
      id: "source",
      type: "paragraph",
      text: `Visit the [official ${guide.game} website](${guide.official}) for more from the developer.`,
    },
  ];
  return {
    id: guide.id,
    siteId: arcade.id,
    type: "post",
    postKind: "app",
    title: guide.title,
    slug: `${guide.id}-guide`,
    excerpt: guide.excerpt,
    status: guide.status,
    category: guide.category,
    coverImage: `/games/${guide.id}.jpg`,
    author: "APK Arcade Editors",
    createdAt: time,
    updatedAt: time,
    blocks,
    seo: {
      title: guide.title,
      description: guide.excerpt,
      canonical: "",
      noindex: false,
    },
  };
}

function page(
  id: string,
  title: string,
  excerpt: string,
  paragraphs: string[],
  status: Entry["status"] = "published",
): Entry {
  const date = "2026-11-20T10:00:00.000Z";
  return {
    id,
    siteId: arcade.id,
    type: "page",
    title,
    slug: id,
    excerpt,
    status,
    category: "Site page",
    coverImage: "",
    createdAt: date,
    updatedAt: date,
    author: "APK Arcade Editors",
    blocks: paragraphs.map((text, i) => ({
      id: `section-${i}`,
      type: "paragraph",
      text,
    })),
    seo: { title, description: excerpt, canonical: "", noindex: false },
  };
}

export function starterWorkspace(): Workspace {
  const entries = guides.map(guideEntry);
  const pages = [
    page("about", "About", "Get to know the editors behind APK Arcade.", [
      "APK Arcade is an independent collection of guides for people who play on Android. We cover the decisions you encounter in your first hours with a game, from choosing a route to making sense of a new mechanic.",
      "Our guides link to the original developer so you can find current release information and the official source.",
    ]),
    page(
      "editorial-policy",
      "Editorial policy",
      "How APK Arcade writes and maintains its Android game guides.",
      [
        "We write for players who want to get back to their game with a clear answer. Each guide opens with a practical summary and names the game and mechanic it covers.",
        "We distinguish gameplay advice from developer announcements and link to primary sources where readers can verify details.",
      ],
    ),
    page(
      "contact",
      "Contact",
      "How to reach the editorial team.",
      [
        "Add the editorial team’s contact details here before publishing this page.",
      ],
      "draft",
    ),
  ];
  const journalEntry = {
    ...entries[4],
    id: "journal-spring",
    siteId: journal.id,
    author: "Pixel Journal Editors",
    status: "published" as const,
  };
  const sizes = [12798, 66363, 86145, 55311, 24769, 25401];
  const media: MediaAsset[] = guides.map((guide, i) => ({
    id: `art-${guide.id}`,
    siteId: arcade.id,
    url: `/games/${guide.id}.jpg`,
    name: `${guide.id}.jpg`,
    alt: `${guide.game} game artwork`,
    size: sizes[i],
    createdAt: entries[i].createdAt,
  }));
  return {
    sites: structuredClone([arcade, journal]),
    entries: [...entries, ...pages, journalEntry],
    media,
    mode: "local",
    user: { name: "Local editor", email: "" },
  };
}

export function originalGuideIds(siteId: string) {
  if (siteId === arcade.id) return guides.map((guide) => guide.id);
  if (siteId === journal.id) return ["journal-spring"];
  return [];
}

// Enrich only original local fixtures whose identity, creation/revision time
// and stock game fields still match. Human-edited entries retain every value.
export function enrichDemoEntry(stored: Entry): Entry {
  const entry = entryWithCurrentArtwork(stored);
  if (entry.type !== "post") return entry;
  if (entry.updatedAt !== entry.createdAt) return withReferenceGameWebsite(entry);
  const guide =
    entry.siteId === arcade.id
      ? guides.find((item) => item.id === entry.id)
      : entry.siteId === journal.id && entry.id === "journal-spring"
        ? guides.find((item) => item.id === "stardew-valley")
        : undefined;
  if (
    !guide ||
    entry.title !== guide.title ||
    entry.slug !== guide.id + "-guide"
  )
    return entry;
  const stock = guideEntry(guide, guides.indexOf(guide));
  if (stock.createdAt !== entry.createdAt) return entry;
  const old = entry.blocks.find((block) => block.type === "game");
  const game = stock.blocks[0];
  if (old) {
    if (
      old.id !== game.id ||
      old.text !== guide.game ||
      old.publisher !== guide.publisher ||
      old.storeUrl !== game.storeUrl ||
      Object.keys(old).some(
        (key) => !["id", "type", "text", "publisher", "storeUrl"].includes(key),
      )
    )
      return entry;
    return {
      ...entry,
      postKind: entry.postKind || "app",
      blocks: entry.blocks.map((block) => (block === old ? game : block)),
    };
  }
  if (JSON.stringify(entry.blocks) !== JSON.stringify(stock.blocks.slice(1)))
    return entry;
  return {
    ...entry,
    postKind: entry.postKind || "app",
    blocks: [game, ...entry.blocks],
  };
}

export function withDemoCatalog(state: Workspace): Workspace {
  return {
    ...state,
    sites: state.sites.map((site) => {
      if (site.id !== arcade.id) return site;
      const upgraded = normalizeSite(site);
      const options = upgraded.theme.appfire!;
      options.featuredIds = [
        "appfire-pubg-mobile",
        "appfire-free-fire",
        "appfire-lords-mobile",
        "appfire-plants-vs-zombies",
        "minecraft",
      ];
      options.ads.header = {
        desktop: "/artwork/appfire-demo-ad.webp",
        mobile: "",
        alt: "Example banner advertisement",
        url: "",
      };
      return upgraded;
    }),
    entries: [...state.entries, ...extraDemoEntries()],
    media: [...state.media, ...extraDemoMedia()],
  };
}

export function withReferenceCatalog(state: Workspace): Workspace {
  // Historic workspaces may already contain some of these fixtures under the
  // earlier ID prefix. Keep their database identities when upgrading the catalog.
  const existingIds = new Map(state.entries.filter((entry) => entry.siteId === arcade.id)
    .map((entry) => [canonicalReferenceId(entry.id), entry.id]));
  const newEntries = [
    ...referenceEntries(),
    page(
      "privacy-policy",
      "Privacy Policy",
      "How this directory handles reader activity and submitted feedback.",
      [
        "You can browse the directory without a reader account. If you choose to rate an app, leave a comment or send a report, the site stores your submission. Reader forms use a browser cookie to limit repeat submissions.",
        "Approved comments are public. Reports and any email address you choose to share in a report are visible to the site’s administrators. Links to publishers and stores open services with their own privacy policies.",
      ],
    ),
    page(
      "dmca-disclaimer",
      "DMCA Disclaimer",
      "How to report a rights concern about an app listing.",
      [
        "App names, logos and screenshots identify the software in this directory. Rights to individual apps and their artwork belong to their respective owners.",
        "To flag material, open the relevant app and use its report form when available. Identify the listing, describe the material and include the URL of the original work. The site’s administrators can review the report and update or remove the listing.",
      ],
    ),
  ].map((entry) => ({ ...entry, id: existingIds.get(entry.id) ?? entry.id }));
  const replaced = new Set(newEntries.map((entry) => entry.id));
  return {
    ...state,
    sites: state.sites.map((site) => {
      if (site.id !== arcade.id) return site;
      const theme = referenceTheme(normalizeSite(site).theme);
      theme.appfire!.featuredIds = referenceOrder.featured.map((id) => existingIds.get(id) ?? id);
      return { ...site, theme };
    }),
    entries: [
      ...state.entries.filter(
        (entry) => entry.siteId !== arcade.id || !replaced.has(entry.id),
      ),
      ...newEntries,
    ],
    media: [...state.media, ...referenceMedia()],
  };
}

export function seedWorkspace(): Workspace {
  return withReferenceCatalog(withDemoCatalog(starterWorkspace()));
}
