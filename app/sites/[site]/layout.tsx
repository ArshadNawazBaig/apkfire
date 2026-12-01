import type { ReactNode } from "react";
import { neonConfigured } from "@/lib/server-config";
import { getAppynOptions } from "@/lib/theme-defaults";
import { PublicRuntime } from "@/components/public/PublicRuntime";
import { loadSite } from "./get-site";

export default async function PublicSiteLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ site: string }>;
}) {
  const { site } = await loadSite((await params).site);
  const connected = neonConfigured();
  const id = connected ? getAppynOptions(site.theme).googleAnalyticsId : "";
  return (
    <PublicRuntime connected={connected} analyticsId={id}>
      {children}
    </PublicRuntime>
  );
}
