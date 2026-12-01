import type { Metadata } from "next";
import Link from "next/link";
import { KeyRound } from "lucide-react";
import styles from "./problem.module.css";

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
    "Check the Neon connection, Google OAuth credentials and workspace database setup, then try again.",
  local:
    "This workspace is running locally. You can open the studio now. Configure Neon and a Google OAuth client when you are ready to use Google sign-in.",
};

export default async function SignInProblem({
  searchParams,
}: {
  searchParams: Promise<{ reason?: string }>;
}) {
  const { reason } = await searchParams;
  return (
    <main className={styles.page}>
      <section className={styles.card}>
        <KeyRound size={26} aria-hidden="true" />
        <h1>Google sign-in</h1>
        <p>
          {issues[reason && Object.hasOwn(issues, reason) ? reason : "setup"]}
        </p>
        <Link href="/">Return to workspace</Link>
      </section>
    </main>
  );
}
