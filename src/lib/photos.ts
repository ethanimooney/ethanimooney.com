import { list } from "@vercel/blob";
import type { ImageMetadata } from "astro";

export interface PhotoItem {
  number: string;
  alt: string;
  thumbSrc: string;
  thumbSrcSet?: string;
  fullSrc: string;
  source: "blob" | "local";
}

const IMAGE_EXTENSIONS = /\.(jpe?g|png|webp|avif)$/i;
const THUMB_WIDTHS = [384, 640, 828] as const;

const localModules = import.meta.glob<{ default: ImageMetadata }>(
  "../assets/images/*.{webp,jpg,jpeg,png}",
  { eager: true },
);

function vercelImageUrl(url: string, width: number, quality = 82): string {
  return `/_vercel/image?url=${encodeURIComponent(url)}&w=${width}&q=${quality}`;
}

function formatAlt(pathname: string, index: number): string {
  const filename = pathname.split("/").pop() ?? "";
  const cleaned = filename
    .replace(/-[A-Za-z0-9]{20,}(?=\.[^.]+$)/, "")
    .replace(/\.[^.]+$/, "")
    .replace(/[-_]+/g, " ")
    .trim();

  if (!cleaned || /^\d+$/.test(cleaned)) {
    return `Photograph ${String(index + 1).padStart(2, "0")} by Ethan Mooney`;
  }
  return `${cleaned} — photograph by Ethan Mooney`;
}

function getLocalPhotos(): PhotoItem[] {
  return Object.entries(localModules)
    .sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }))
    .map(([, mod], index) => ({
      number: String(index + 1).padStart(2, "0"),
      alt: `Photograph ${String(index + 1).padStart(2, "0")} by Ethan Mooney`,
      thumbSrc: mod.default.src,
      fullSrc: mod.default.src,
      source: "local",
    }));
}

export async function getPhotos(): Promise<PhotoItem[]> {
  const token = process.env.BLOB_READ_WRITE_TOKEN;
  const oidcToken = process.env.VERCEL_OIDC_TOKEN;
  const storeId = process.env.BLOB_STORE_ID;

  const hasBlobAuth = Boolean(token || (oidcToken && storeId));
  if (!hasBlobAuth) {
    return getLocalPhotos();
  }

  try {
    const allBlobs = [];
    let cursor: string | undefined;

    do {
      const page = await list({
        cursor,
        limit: 100,
        ...(token ? { token } : { oidcToken, storeId }),
      });
      allBlobs.push(...page.blobs);
      cursor = page.hasMore ? page.cursor : undefined;
    } while (cursor);

    const imageBlobs = allBlobs
      .filter((blob) => blob.size > 0 && IMAGE_EXTENSIONS.test(blob.pathname))
      .sort((a, b) => {
        const timeDiff = b.uploadedAt.getTime() - a.uploadedAt.getTime();
        if (timeDiff !== 0) return timeDiff;
        return a.pathname.localeCompare(b.pathname, undefined, {
          numeric: true,
        });
      });

    if (imageBlobs.length === 0) {
      return getLocalPhotos();
    }

    const useVercelOptimizer = Boolean(process.env.VERCEL);

    return imageBlobs.map((blob, index) => ({
      number: String(index + 1).padStart(2, "0"),
      alt: formatAlt(blob.pathname, index),
      thumbSrc: useVercelOptimizer
        ? vercelImageUrl(blob.url, 640, 80)
        : blob.url,
      thumbSrcSet: useVercelOptimizer
        ? THUMB_WIDTHS.map(
            (w) => `${vercelImageUrl(blob.url, w, 80)} ${w}w`,
          ).join(", ")
        : undefined,
      fullSrc: useVercelOptimizer
        ? vercelImageUrl(blob.url, 1920, 85)
        : blob.url,
      source: "blob",
    }));
  } catch (error) {
    console.error(
      "[photos] Failed to load from Vercel Blob, falling back to local assets:",
      error,
    );
    return getLocalPhotos();
  }
}
