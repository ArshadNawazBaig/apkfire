import { referenceMenu } from "./appfire-reference-menu";
import { getAppfireOptions, referenceBranding } from "./theme-defaults";
import type { Theme } from "./types";

// Applied once to the untouched demonstration site. All fields then belong to
// the site, so its editor can replace the wordmark, images, links and copy.
export function referenceTheme(theme: Theme): Theme {
  const options = getAppfireOptions(theme);
  return {
    ...theme,
    heroTitle: referenceBranding.heroTitle,
    heroSubtitle:
      "Find Android apps for work, play and everything in between. Discover games, creative tools and the latest releases. Read up on features, compare versions and explore what each update brings. Browse by category, from photography and entertainment to education and communication, and find your next favorite app today!",
    appfire: {
      ...options,
      referenceCatalog: true,
      logo: referenceBranding.logo,
      favicon: "/artwork/appfire-icon.png",
      categories: [
        "Action",
        "Arcade",
        "Communication",
        "Photography",
        "Social",
        "Strategy",
        "Tools",
      ],
      homeCategories: [
        "Action",
        "Communication",
        "Photography",
        "Social",
        "Tools",
      ],
      homeBlogCount: 2,
      infoFields: [
        "publisher",
        "releaseDate",
        "updatedDate",
        "size",
        "version",
        "android",
        "installs",
      ],
      homeOutro:
        "Browse games, creative tools and everyday essentials from our Android catalog. Each listing brings the release information, device requirements and screenshots together. Catch up on newly updated apps, explore the most popular picks or open a category to discover something new.\nLook through the featured apps and guides to get more from your Android device.",
      sections: [
        "description",
        "news",
        "downloads",
        "versions",
        "video",
        "screenshots",
        "related",
      ],
      labels: {
        ...options.labels,
        versions: "Versions",
        related: "Related apps",
      },
      social: {
        facebook: "https://facebook.com",
        x: "https://twitter.com",
        instagram: "https://instagram.com",
        youtube: "https://youtube.com",
        pinterest: "https://pinterest.com",
        telegram: "https://telegram.org",
      },
      footerText: referenceBranding.footerText,
      menus: {
        header: referenceMenu("header"),
        mobile: referenceMenu("mobile"),
        footer: [
          { id: "privacy", label: "Privacy Policy", url: "/privacy-policy" },
          { id: "dmca", label: "DMCA Disclaimer", url: "/dmca-disclaimer" },
        ],
      },
      ads: {
        ...options.ads,
        header: {
          desktop: "/artwork/appfire-demo-ad.webp",
          mobile: "",
          url: "",
          alt: "Test ads",
        },
        singleMiddle: {
          desktop: "/artwork/appfire-middle-ad.webp",
          mobile: "",
          url: "",
          alt: "Test ads",
        },
        single: {
          desktop: "/artwork/appfire-post-ad.webp",
          mobile: "",
          url: "",
          alt: "Test ads",
        },
      },
    },
  };
}
