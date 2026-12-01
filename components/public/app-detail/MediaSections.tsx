"use client";
import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Play, X } from "lucide-react";
import type { AppScreenshot } from "@/lib/types";
import { secureUrl } from "./app-links";

export function ScreenshotGallery({
  images,
  lazy,
}: {
  images: AppScreenshot[];
  lazy: boolean;
}) {
  const [index, setIndex] = useState<number | null>(null);
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (index !== null && !ref.current?.open) ref.current?.showModal();
  }, [index]);
  function move(amount: number) {
    setIndex((i) =>
      i === null ? null : (i + amount + images.length) % images.length,
    );
  }
  return (
    <>
      <div className="appfire-screens">
        {images.map((s, i) => (
          <button
            type="button"
            key={i}
            onClick={() => setIndex(i)}
            aria-label={"Open " + (s.alt || "screenshot " + (i + 1))}
          >
            <img alt={s.alt} src={s.url} loading={lazy ? "lazy" : "eager"} />
          </button>
        ))}
      </div>
      {index !== null && (
        <dialog
          ref={ref}
          className="appfire-lightbox"
          aria-label="Screenshot viewer"
          onCancel={() => setIndex(null)}
          onKeyDown={(e) => {
            if (e.key === "ArrowRight") move(1);
            if (e.key === "ArrowLeft") move(-1);
          }}
        >
          <div>
            <button
              aria-label="Close screenshot"
              onClick={() => setIndex(null)}
            >
              <X />
            </button>
          </div>
          <img src={images[index].url} alt={images[index].alt} />
          <footer>
            <button
              aria-label="Previous screenshot"
              onClick={() => move(-1)}
              disabled={images.length < 2}
            >
              <ChevronLeft />
            </button>
            <span>
              {index + 1} / {images.length}
            </span>
            <button
              aria-label="Next screenshot"
              onClick={() => move(1)}
              disabled={images.length < 2}
            >
              <ChevronRight />
            </button>
          </footer>
        </dialog>
      )}
    </>
  );
}
export function AppVideo({ url }: { url: string }) {
  const [play, setPlay] = useState(false);
  const href = secureUrl(url);
  if (!href) return null;
  const destination = new URL(href);
  const id =
    destination.hostname === "youtu.be"
      ? destination.pathname.slice(1)
      : ["www.youtube.com", "youtube.com", "m.youtube.com"].includes(
            destination.hostname,
          )
        ? destination.searchParams.get("v") ||
          destination.pathname.match(/^\/(?:embed|shorts)\/([\w-]+)/)?.[1]
        : null;
  if (id && /^[\w-]{11}$/.test(id))
    return play ? (
      <iframe
        title="App video"
        src={"https://www.youtube-nocookie.com/embed/" + id + "?autoplay=1"}
        allow="autoplay; encrypted-media; picture-in-picture"
        allowFullScreen
        className="appfire-player"
      />
    ) : (
      <button className="appfire-video-poster" onClick={() => setPlay(true)}>
        <Play size={30} />
        Play video
      </button>
    );
  if (/\.(mp4|webm|ogg)$/i.test(destination.pathname))
    return (
      <video src={href} className="appfire-player" controls preload="none" />
    );
  return (
    <a
      className="appfire-action"
      href={href}
      target="_blank"
      rel="noopener noreferrer"
    >
      <Play size={16} />
      Watch video
    </a>
  );
}
