import { notFound, redirect } from "next/navigation";
import { getPublicSites, getPublicSite, getPublishedEntry, getPublishedCards } from "@/lib/public-catalog";
import { directoryPath, entryPath } from "@/components/public/paths";
import { categoryForSlug, categorySlug } from "@/components/public/category-menu";

export const dynamic = "force-dynamic";
interface Props {
  params: Promise<{ path?: string[] }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}
// Accept the demo's public permalinks and take readers to the editable site's
// canonical URLs, even after its local slug is changed.
export default async function DemoPermalink({ params, searchParams }: Props) {
  const sites = await getPublicSites();
  const site =
    sites.find(
      (s) => s.id === "apk-arcade" && s.theme.appfire?.referenceCatalog,
    ) ?? sites.find((s) => s.theme.appfire?.referenceCatalog);
  if (!site) notFound();
  const path = [...((await params).path ?? [])];
  let page: number | undefined;
  if (path.at(-2) === "page" && /^\d+$/.test(path.at(-1) || "")) {
    page = Number(path.at(-1));
    path.splice(-2);
    if (!Number.isSafeInteger(page) || !page || page > 100000) notFound();
  }
  const search = (await searchParams).s;
  if (!path.length)
    redirect(
      directoryPath(site, {
        page,
        q: typeof search === "string" ? search : undefined,
      }),
    );
  if (path.length === 1 && path[0] === "blog")
    redirect(directoryPath(site, { section: "blog", page }));
  if (path.length === 2 && path[0] === "category") {
    const record = await getPublicSite(site.slug);
    if (!record) notFound();
    const category = categoryForSlug(site, await getPublishedCards(site.id, record.revision), path[1]);
    if (!category) notFound();
    redirect(directoryPath(site, { category, page }));
  }
  if (path.length === 2 && (path[0] === "dev" || path[0] === "tag")) {
    const record = await getPublicSite(site.slug);
    const developer = path[0] === "dev";
    const terms =
      (record && await getPublishedCards(site.id, record.revision))?.flatMap((e) =>
        developer
          ? e.game?.publisher ? [e.game.publisher] : []
          : e.tags || [],
      ) || [];
    const name = terms.find((term) => categorySlug(term) === path[1]);
    if (name)
      redirect(
        directoryPath(
          site,
          developer ? { developer: name, page } : { tag: name, page },
        ),
      );
    notFound();
  }
  if (page) notFound();
  let slug =
    path.length === 2 && path[0] === "blog"
      ? path[1]
      : path.length === 1
        ? path[0]
        : "";
  if (slug === "dmca") slug = "dmca-disclaimer";
  const entry = slug && await getPublishedEntry(site.id, slug);
  if (!entry) notFound();
  redirect(entryPath(site, entry));
}
