"use client";

import { createContext, useContext } from "react";

const DocumentNonce = createContext<string | null>(null);

export const DocumentNonceProvider = DocumentNonce.Provider;
export function useDocumentNonce() {
  return useContext(DocumentNonce) ?? undefined;
}
