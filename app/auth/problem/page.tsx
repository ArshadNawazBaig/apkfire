import type { Metadata } from "next";
import Link from "next/link";
import { StudioBrand } from "@/components/studio/UI";
import "@/styles/studio.css";

export const metadata: Metadata = {
  title: "Google sign-in · ArcadePress",
  robots: { index: false, follow: false },
};
const issues: Record<string, string> = {
  denied:
    "This Google account does not have access to the workspace. Use an account on the studio admin list.",
  expired:
    "The sign-in request has expired. Start a new request from the workspace.",
  cancelled:
    "Google sign-in was interrupted. Return to the workspace when you are ready to sign in.",
  setup:
    "Check the Google OAuth client and workspace configuration, then try again.",
  credentials:
    "Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in the server environment, then restart the local server or redeploy the hosted app.",
  local:
    "This local workspace opens directly. To require Google sign-in, set LOCAL_ADMIN_EMAIL and the Google OAuth credentials in .env.local.",
};

export default async function SignInProblem({
  searchParams,
}: {
  searchParams: Promise<{ reason?: string }>;
}) {
  const { reason } = await searchParams;
  return (
    <main className="gate-screen">
      <section className="gate-card">
        <StudioBrand />
        <h1>{reason === "credentials" ? "Google sign-in needs setup" : "Google sign-in"}</h1>
        <p>
          {issues[reason && Object.hasOwn(issues, reason) ? reason : "setup"]}
        </p>
        <Link className="btn primary" href="/">Return to workspace</Link>
      </section>
    </main>
  );
}
