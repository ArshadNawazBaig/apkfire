"use client";

import { useCallback, useState, type ComponentPropsWithoutRef } from "react";

// Only transform the CMS's own original, unsigned Cloudinary uploads. Preserve
// external URLs, local images and publisher-supplied transformations verbatim.
const managedUpload = /^(https:\/\/res\.cloudinary\.com\/[a-z0-9_-]+\/image\/upload\/)((?:v\d+\/)?(?:ArcadePress|apkfire)\/[\w-]+\/[\w-]+\/[\w-]+\.webp)$/i;
const widths = {
  icon: [64, 128, 256, 512, 1024],
  cover: [480, 800, 1280, 1920],
} as const;

type Props = Omit<ComponentPropsWithoutRef<"img">, "src" | "srcSet" | "onError"> & {
  src: string;
  variant: keyof typeof widths;
  sizes: string;
};

export function ReaderImage({ src, variant, sizes, ...attributes }: Props) {
  const match = src.match(managedUpload);
  if (!match) return <img {...attributes} decoding="async" src={src} />;
  const candidates = widths[variant].map((width) =>
    `${match[1]}c_limit,w_${width},f_auto,q_auto/${match[2]} ${width}w`
  ).join(", ");
  return <ManagedImage {...attributes} src={src} srcSet={candidates} sizes={sizes} />;
}

function ManagedImage({ src, srcSet, sizes, loading, ...attributes }:
  Omit<Props, "variant"> & { srcSet: string }) {
  const [failed, setFailed] = useState("");
  const responsive = failed !== src;
  // A response can fail while the server-rendered image is still hydrating.
  const checkLoaded = useCallback((image: HTMLImageElement | null) => {
    if (image?.currentSrc && image.complete && !image.naturalWidth) setFailed(src);
  }, [src]);
  return (
    <img
      {...attributes}
      ref={checkLoaded}
      loading={loading}
      decoding="async"
      src={src}
      srcSet={responsive ? srcSet : undefined}
      sizes={responsive ? (loading === "lazy" ? "auto, " + sizes : sizes) : undefined}
      onError={responsive ? () => setFailed(src) : undefined}
    />
  );
}
