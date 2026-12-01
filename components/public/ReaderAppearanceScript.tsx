import { useDocumentNonce } from "@/components/DocumentNonce";

// Run as the HTML parser enters the reader, before it can paint the page content.
// The storage key is an escaped data attribute so the script is identical for every site.
const initializeAppearance = `(() => {
  const script = document.currentScript;
  const reader = script.parentElement;
  let saved;
  try {
    if (script.dataset.storageKey) saved = localStorage.getItem(script.dataset.storageKey);
  } catch {}
  if (saved === "light" || saved === "dark") {
    reader.dataset.mode = saved;
  } else if (reader.dataset.appearance === "system") {
    reader.dataset.mode = matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }
})();`;

export function ReaderAppearanceScript({ storageKey }: { storageKey?: string }) {
  const nonce = useDocumentNonce();
  return <script nonce={nonce} data-storage-key={storageKey} dangerouslySetInnerHTML={{ __html: initializeAppearance }} />;
}
