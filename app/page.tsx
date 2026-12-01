import "@/styles/studio.css";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Studio } from "@/components/studio/Studio";
import { getWorkspace } from "@/lib/workspace";
import { localLoginOrigin, StudioError, neonConfigured } from "@/lib/server-config";
export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Workspace overview · ArcadePress",
  robots: { index: false, follow: false },
};
export default async function Home() {
  const canonical = localLoginOrigin(await headers());
  if (canonical) redirect(canonical + "/admin");
  try {
    if (neonConfigured()) return <Studio initial={null} loadOnMount />;
    return <Studio initial={await getWorkspace()} />;
  } catch (error) {
    return (
      <Studio
        initial={null}
        initialError={
          error instanceof StudioError
            ? error.message
            : "The workspace could not be opened. Check your local configuration and try again."
        }
      />
    );
  }
}
