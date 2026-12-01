export const baseContentPolicy =
  "base-uri 'self'; object-src 'none'; frame-ancestors 'none'; form-action 'self'; img-src 'self' data: blob: https:";

export const ampContentPolicy =
  baseContentPolicy + "; script-src https://cdn.ampproject.org; script-src-attr 'none'";

export function documentContentPolicy(nonce: string) {
  return baseContentPolicy +
    `; script-src 'self' 'nonce-${nonce}' 'strict-dynamic' https://www.google.com https://www.gstatic.com https://www.googletagmanager.com; script-src-attr 'none'; worker-src 'self' blob:`;
}
