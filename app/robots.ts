import type { MetadataRoute } from "next";
import { appOrigin } from "@/components/public/PublicMetadata";
import { requestSiteBinding } from "./sites/[site]/get-site";

export const dynamic = "force-dynamic";

export default async function robots(): Promise<MetadataRoute.Robots> {
  const binding = await requestSiteBinding();
  if (binding)
    return {
      rules: {
        userAgent: "*",
        allow: "/",
        disallow: ["/api/", "/auth/", "/admin", "/gate/", "/l/", "/sites/"],
      },
      sitemap: `https://${binding.hostname}/sitemap.xml`,
    };
  return {
    rules: {
      userAgent: "*",
      allow: [
        "/sites/",
        "/games/",
        "/artwork/",
        "/appfire/",
        "/_next/static/",
        "/_next/image",
        "/api/images/",
      ],
      disallow: "/",
    },
    sitemap: `${appOrigin()}/sitemap.xml`,
  };
}
