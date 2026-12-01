"use client";
import { createContext, useContext, type ReactNode } from "react";
import { useDocumentNonce } from "@/components/DocumentNonce";
import Script from "next/script";

const ConnectedContext = createContext(false);
export function usePublicConnected() {
  return useContext(ConnectedContext);
}

export function PublicRuntime({
  connected,
  analyticsId,
  children,
}: {
  connected: boolean;
  analyticsId: string;
  children: ReactNode;
}) {
  const nonce = useDocumentNonce();
  const id =
    connected && /^G-[A-Z0-9]{1,14}$/.test(analyticsId) ? analyticsId : "";
  return (
    <ConnectedContext.Provider value={connected}>
      {children}
      {id && (
        <>
          <Script
            nonce={nonce}
            src={`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(id)}`}
            strategy="afterInteractive"
          />
          <Script
            nonce={nonce}
            id={`public-analytics-${id}`}
            strategy="afterInteractive"
          >{`window.dataLayer = window.dataLayer || []; function gtag(){window.dataLayer.push(arguments);} gtag('js', new Date()); gtag('config', ${JSON.stringify(id)});`}</Script>
        </>
      )}
    </ConnectedContext.Provider>
  );
}
