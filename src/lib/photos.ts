import { list } from "@vercel/blob";
import { metric } from "@vercel/functions";
import type { ImageMetadata } from "astro";

export interface PhotoItem {
  id: string;
  number: string;
  alt: string;
  thumbSrc: string;
  thumbSrcSet?: string;
  fullSrc: string;
  width?: number;
  height?: number;
  isLandscape?: boolean;
  source: "blob" | "local";
}

interface PhotoDimensionEntry {
  width: number;
  height: number;
}

const MANIFEST_PATHNAME = "images/_manifest.json";
const LANDSCAPE_RATIO = 1.05;

// Filenames to highlight in the homepage "recent frames" strip (in order).
// You can also prefix any uploaded filename with "featured-" to promote it automatically.
export const FEATURED_FILENAMES = [
  "DSCF1394.jpg",
  "DSCF3758.jpg",
  "DSCF2641.jpg",
];

const IMAGE_EXTENSIONS = /\.(jpe?g|png|webp|avif)$/i;
const THUMB_WIDTHS = [384, 640, 828, 1200] as const;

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
    .map(([filePath, mod], index) => {
      const { width, height } = mod.default;
      return {
        id: filePath.split("/").pop() ?? String(index + 1),
        number: String(index + 1).padStart(2, "0"),
        alt: `Photograph ${String(index + 1).padStart(2, "0")} by Ethan Mooney`,
        thumbSrc: mod.default.src,
        fullSrc: mod.default.src,
        width,
        height,
        isLandscape: width > height * LANDSCAPE_RATIO,
        source: "local",
      };
    });
}

async function fetchManifest(
  url: string,
): Promise<Record<string, PhotoDimensionEntry>> {
  try {
    const res = await fetch(url);
    if (!res.ok) return {};
    const data = (await res.json()) as Record<string, PhotoDimensionEntry>;
    return data && typeof data === "object" ? data : {};
  } catch {
    return {};
  }
}

export function pickFeaturedPhotos(
  photos: PhotoItem[],
  count = 3,
): Array<{ photo: PhotoItem; index: number }> {
  const indexed = photos.map((photo, index) => ({ photo, index }));
  const picked: Array<{ photo: PhotoItem; index: number }> = [];
  const used = new Set<number>();

  // 1. Any blob prefixed with "featured-" takes top priority
  for (const entry of indexed) {
    if (picked.length >= count) break;
    if (/^featured[-_]/i.test(entry.photo.id)) {
      picked.push(entry);
      used.add(entry.index);
    }
  }

  // 2. Explicit curated filenames in FEATURED_FILENAMES order
  for (const name of FEATURED_FILENAMES) {
    if (picked.length >= count) break;
    const match = indexed.find(
      (entry) =>
        !used.has(entry.index) &&
        entry.photo.id.toLowerCase() === name.toLowerCase(),
    );
    if (match) {
      picked.push(match);
      used.add(match.index);
    }
  }

  // 3. Fill any remaining slots with latest photos
  for (const entry of indexed) {
    if (picked.length >= count) break;
    if (!used.has(entry.index)) {
      picked.push(entry);
      used.add(entry.index);
    }
  }

  return picked;
}

export async function getPhotos(): Promise<PhotoItem[]> {
  const hasBlobConfig = Boolean(
    process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID,
  );
  if (!hasBlobConfig) {
    metric("photos.load", 1, { outcome: "local" });
    return getLocalPhotos();
  }

  const startedAt = performance.now();

  try {
    const allBlobs = [];
    let cursor: string | undefined;

    do {
      const page = await list({
        cursor,
        limit: 100,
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
      metric("photos.load", 1, { outcome: "empty_fallback" });
      metric(
        "photos.load.duration_ms",
        Math.round(performance.now() - startedAt),
        { outcome: "empty_fallback" },
      );
      return getLocalPhotos();
    }

    metric("photos.load", 1, { outcome: "blob" });
    metric(
      "photos.load.duration_ms",
      Math.round(performance.now() - startedAt),
      { outcome: "blob" },
    );

    const manifestBlob = allBlobs.find(
      (blob) => blob.pathname === MANIFEST_PATHNAME && blob.size > 0,
    );
    const manifest = manifestBlob ? await fetchManifest(manifestBlob.url) : {};

    const useVercelOptimizer = Boolean(process.env.VERCEL);

    return imageBlobs.map((blob, index) => {
      const id = blob.pathname.split("/").pop() ?? String(index + 1);
      const dims = manifest[id] ?? manifest[blob.pathname];
      const hasValidDims =
        dims &&
        Number.isFinite(dims.width) &&
        Number.isFinite(dims.height) &&
        dims.width > 0 &&
        dims.height > 0;

      return {
        id,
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
        width: hasValidDims ? dims.width : undefined,
        height: hasValidDims ? dims.height : undefined,
        isLandscape: hasValidDims
          ? dims.width > dims.height * LANDSCAPE_RATIO
          : undefined,
        source: "blob",
      };
    });
  } catch (error) {
    metric("photos.load", 1, { outcome: "error" });
    metric(
      "photos.load.duration_ms",
      Math.round(performance.now() - startedAt),
      { outcome: "error" },
    );
    console.error(
      "[photos] Failed to load from Vercel Blob, falling back to local assets:",
      error,
    );
    return getLocalPhotos();
  }
}
