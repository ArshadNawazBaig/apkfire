"use client";

import { useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { MediaAsset } from "@/lib/types";

const pageSize = 36;

export function PagedMediaGrid({
  assets,
  className,
  children,
}: {
  assets: MediaAsset[];
  className: string;
  children: (asset: MediaAsset) => ReactNode;
}) {
  const [page, setPage] = useState(0);
  const pages = Math.ceil(assets.length / pageSize);
  const current = Math.min(page, Math.max(0, pages - 1));
  const start = current * pageSize;
  return (
    <>
      {pages > 1 && (
        <nav className="media-pagination" aria-label="Image pages">
          <span aria-live="polite">
            {start + 1}–{Math.min(start + pageSize, assets.length)} of {assets.length}
          </span>
          <button type="button" className="icon-button" aria-label="Previous image page"
            disabled={current === 0} onClick={() => setPage(current - 1)}>
            <ChevronLeft size={17} />
          </button>
          <button type="button" className="icon-button" aria-label="Next image page"
            disabled={current + 1 === pages} onClick={() => setPage(current + 1)}>
            <ChevronRight size={17} />
          </button>
        </nav>
      )}
      <div className={className} key={current}>
        {assets.slice(start, start + pageSize).map(children)}
      </div>
    </>
  );
}
