interface CaptchaApi {
  ready(callback: () => void): void;
  execute(key: string, params: { action: string }): Promise<string>;
}
declare global {
  interface Window {
    grecaptcha?: CaptchaApi;
  }
}
let scriptLoad: Promise<CaptchaApi> | undefined;
function load(key: string) {
  if (!scriptLoad)
    scriptLoad = new Promise<CaptchaApi>((resolve, reject) => {
      const script = document.createElement("script");
      const fail = () => {
        clearTimeout(timer);
        script.remove();
        scriptLoad = undefined;
        reject(new Error("Verification could not load. Try again."));
      };
      const timer = setTimeout(fail, 10000);
      script.src =
        "https://www.google.com/recaptcha/api.js?render=" +
        encodeURIComponent(key);
      script.async = true;
      script.onerror = fail;
      script.onload = () => {
        const api = window.grecaptcha;
        if (!api) {
          fail();
          return;
        }
        api.ready(() => {
          clearTimeout(timer);
          resolve(api);
        });
      };
      document.head.append(script);
    });
  return scriptLoad;
}
export async function reportToken() {
  const response = await fetch("/api/catalog/providers", { cache: "no-store" });
  if (!response.ok) throw new Error("Verification settings are unavailable.");
  const { v3, connected } = await response.json();
  if (!connected) return undefined;
  if (!v3)
    throw new Error(
      "Report verification is unavailable. Contact the website editor."
    );
  const api = await load(v3);
  return api.execute(v3, { action: "reader_report" });
}
