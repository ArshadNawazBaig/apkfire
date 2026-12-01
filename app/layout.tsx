import { headers } from "next/headers";
import { DocumentNonceProvider } from "@/components/DocumentNonce";
import type { Metadata } from "next";
import "@fontsource-variable/dm-sans/index.css";
import "@fontsource-variable/open-sans/index.css";
import "@fontsource-variable/rubik/index.css";
import "@/styles/base.css";
export const metadata: Metadata = {
  title: "ArcadePress Studio",
  description: "A publishing workspace for your Android gaming websites.",
};
export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const nonce = (await headers()).get("x-arcade-nonce");
  return (
    <html lang="en">
      <body><DocumentNonceProvider value={nonce}>{children}</DocumentNonceProvider></body>
    </html>
  );
}
