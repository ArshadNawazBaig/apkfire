import { headers } from "next/headers";
import { frameCatalog } from "@/components/public/frame-catalog";
import { publicDestination, getPublishedCards } from "@/lib/public-catalog";
import Script from "next/script";
import { notFound } from "next/navigation";
import { findReaderSite } from "@/app/sites/[site]/get-site";
import {
  requiresDownloadGate,
} from "@/lib/catalog-shortlinks";
import { captchaConfig } from "@/lib/recaptcha-server";
import { GateForm } from "@/components/public/app-detail/GateForm";
import { SiteFrame } from "@/components/public/SiteFrame";
import { PublicRuntime } from "@/components/public/PublicRuntime";
import { neonConfigured } from "@/lib/server-config";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Download verification",
  robots: { index: false, follow: false },
};
export default async function Gate({
  params,
}: {
  params: Promise<{ site: string; key: string }>;
}) {
  const { site, key } = await params;
  const data = await findReaderSite(site);
  if (
    !data ||
    !requiresDownloadGate(data.site) ||
    !(await publicDestination(data.site.id, key))
  )
    notFound();
  const config = captchaConfig("v2");
  const nonce = (await headers()).get("x-arcade-nonce") ?? undefined;
  const { entries } = frameCatalog(data.site, await getPublishedCards(data.site.id, data.revision), { sidebar: false });
  return (
    <PublicRuntime connected={neonConfigured()} analyticsId="">
      <SiteFrame
        site={data.site}
        entries={entries}
        searchEntries={[]}
        searchTarget={{ view: "gate" }}
        pages={entries.filter((entry) => entry.type === "page")}
      >
        <main className="ap-download-check">
          <h1>Download verification</h1>
          {config ? (
            <>
              <GateForm site={site} destination={key} siteKey={config.key} />
              <Script
                nonce={nonce}
                src="https://www.google.com/recaptcha/api.js"
                strategy="afterInteractive"
              />
            </>
          ) : (
            <p>
              Download verification is temporarily unavailable. Contact the website
              editor.
            </p>
          )}
        </main>
      </SiteFrame>
    </PublicRuntime>
  );
}
