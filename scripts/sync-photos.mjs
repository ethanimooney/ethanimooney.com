#!/usr/bin/env node
import { readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";
import { parseArgs } from "node:util";
import { del, list, put } from "@vercel/blob";

const IMAGE_EXTENSIONS = /\.(jpe?g|png|webp|avif)$/i;
const PREFIX = "images/";
const MANIFEST_PATHNAME = `${PREFIX}_manifest.json`;

function getExifOrientation(buf, start, end) {
  if (start + 14 > end) return 1;
  if (buf.toString("ascii", start, start + 6) !== "Exif\0\0") return 1;
  const tiff = start + 6;
  const le = buf.toString("ascii", tiff, tiff + 2) === "II";
  const read16 = (o) => (le ? buf.readUInt16LE(o) : buf.readUInt16BE(o));
  const read32 = (o) => (le ? buf.readUInt32LE(o) : buf.readUInt32BE(o));
  const ifd0 = tiff + read32(tiff + 4);
  if (ifd0 + 2 > end) return 1;
  const entries = read16(ifd0);
  for (let i = 0; i < entries; i++) {
    const entry = ifd0 + 2 + i * 12;
    if (entry + 12 > end) break;
    if (read16(entry) === 0x0112) {
      return read16(entry + 8);
    }
  }
  return 1;
}

function readImageDimensions(buf) {
  // PNG
  if (
    buf.length >= 24 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47
  ) {
    return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
  }

  // WebP
  if (
    buf.length >= 30 &&
    buf.toString("ascii", 0, 4) === "RIFF" &&
    buf.toString("ascii", 8, 12) === "WEBP"
  ) {
    const chunk = buf.toString("ascii", 12, 16);
    if (chunk === "VP8X") {
      return {
        width: 1 + buf.readUIntLE(24, 3),
        height: 1 + buf.readUIntLE(27, 3),
      };
    }
    if (chunk === "VP8 ") {
      return {
        width: buf.readUInt16LE(26) & 0x3fff,
        height: buf.readUInt16LE(28) & 0x3fff,
      };
    }
    if (chunk === "VP8L") {
      const bits = buf.readUInt32LE(21);
      return {
        width: (bits & 0x3fff) + 1,
        height: ((bits >> 14) & 0x3fff) + 1,
      };
    }
  }

  // JPEG
  if (buf.length >= 4 && buf[0] === 0xff && buf[1] === 0xd8) {
    let offset = 2;
    let orientation = 1;
    while (offset + 4 <= buf.length) {
      if (buf[offset] !== 0xff) break;
      const marker = buf[offset + 1];
      if (marker === 0xd9 || marker === 0xda) break;
      const len = buf.readUInt16BE(offset + 2);
      if (len < 2 || offset + 2 + len > buf.length) break;
      if (marker === 0xe1) {
        orientation = getExifOrientation(buf, offset + 4, offset + 2 + len);
      }
      const isSof =
        marker >= 0xc0 &&
        marker <= 0xcf &&
        marker !== 0xc4 &&
        marker !== 0xc8 &&
        marker !== 0xcc;
      if (isSof && offset + 9 <= buf.length) {
        const height = buf.readUInt16BE(offset + 5);
        const width = buf.readUInt16BE(offset + 7);
        return orientation >= 5 && orientation <= 8
          ? { width: height, height: width }
          : { width, height };
      }
      offset += 2 + len;
    }
  }

  return null;
}

async function loadEnvFile(filePath) {
  try {
    const content = await readFile(filePath, "utf8");
    for (const rawLine of content.split("\n")) {
      const line = rawLine.trim();
      if (!line || line.startsWith("#")) continue;
      const eq = line.indexOf("=");
      if (eq === -1) continue;
      const key = line.slice(0, eq).trim();
      let value = line.slice(eq + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      if (!(key in process.env)) {
        process.env[key] = value;
      }
    }
  } catch {
    // .env.local is optional if env vars are already exported
  }
}

function getContentType(filename) {
  const ext = path.extname(filename).toLowerCase();
  if (ext === ".jpg" || ext === ".jpeg") return "image/jpeg";
  if (ext === ".png") return "image/png";
  if (ext === ".webp") return "image/webp";
  if (ext === ".avif") return "image/avif";
  return "application/octet-stream";
}

async function main() {
  const { values, positionals } = parseArgs({
    options: {
      "dry-run": { type: "boolean", default: false },
      store: { type: "string" },
      help: { type: "boolean", short: "h", default: false },
    },
    allowPositionals: true,
  });

  if (values.help || positionals.length === 0) {
    console.log(
      [
        "Usage: npm run sync-photos -- <folder> [--dry-run] [--store <store_id>]",
        "",
        "Syncs a local folder of exported Lightroom photos to the Vercel Blob store (images/).",
        "Uploads new/updated files and removes blobs no longer in the local folder.",
      ].join("\n"),
    );
    process.exit(values.help ? 0 : 1);
  }

  await loadEnvFile(path.resolve(".env.local"));

  const folder = path.resolve(positionals[0]);
  const dryRun = Boolean(values["dry-run"]);
  const token = process.env.BLOB_READ_WRITE_TOKEN;
  const oidcToken = process.env.VERCEL_OIDC_TOKEN;
  const storeId = values.store || process.env.BLOB_STORE_ID;

  if (!token && !(oidcToken && storeId)) {
    console.error(
      "Missing Vercel Blob credentials. Set BLOB_READ_WRITE_TOKEN, or run `vercel env pull .env.local` and set BLOB_STORE_ID (or pass --store <store_id>).",
    );
    process.exit(1);
  }

  const authOpts = token ? { token } : { oidcToken, storeId };

  const entries = await readdir(folder, { withFileTypes: true });
  const localFiles = new Map();
  for (const entry of entries) {
    if (!entry.isFile() || !IMAGE_EXTENSIONS.test(entry.name)) continue;
    const fullPath = path.join(folder, entry.name);
    const info = await stat(fullPath);
    localFiles.set(`${PREFIX}${entry.name}`, {
      fullPath,
      name: entry.name,
      size: info.size,
    });
  }

  const remoteBlobs = [];
  let cursor;
  do {
    const page = await list({
      prefix: PREFIX,
      cursor,
      limit: 100,
      ...authOpts,
    });
    remoteBlobs.push(...page.blobs);
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);

  const remoteMap = new Map();
  for (const blob of remoteBlobs) {
    if (blob.size === 0 || !IMAGE_EXTENSIONS.test(blob.pathname)) continue;
    remoteMap.set(blob.pathname, blob);
  }

  const toUpload = [];
  const skipped = [];
  for (const [pathname, local] of localFiles) {
    const existing = remoteMap.get(pathname);
    if (existing && existing.size === local.size) {
      skipped.push(pathname);
    } else {
      toUpload.push({ pathname, ...local });
    }
  }

  const toDelete = [];
  for (const [pathname, blob] of remoteMap) {
    if (!localFiles.has(pathname)) {
      toDelete.push({ pathname, url: blob.url });
    }
  }

  console.log(
    `${dryRun ? "[dry-run] " : ""}Syncing ${folder} -> Vercel Blob (${PREFIX})`,
  );
  console.log(
    `  upload: ${toUpload.length}, unchanged: ${skipped.length}, delete: ${toDelete.length}`,
  );

  for (const item of toUpload) {
    console.log(`  + ${item.pathname} (${Math.round(item.size / 1024)} KB)`);
    if (!dryRun) {
      const body = await readFile(item.fullPath);
      await put(item.pathname, body, {
        access: "public",
        addRandomSuffix: false,
        allowOverwrite: true,
        contentType: getContentType(item.name),
        ...authOpts,
      });
    }
  }

  for (const item of toDelete) {
    console.log(`  - ${item.pathname}`);
    if (!dryRun) {
      await del(item.url, authOpts);
    }
  }

  const manifest = {};
  for (const [, local] of localFiles) {
    try {
      const dims = readImageDimensions(await readFile(local.fullPath));
      if (dims) {
        manifest[local.name] = dims;
      }
    } catch {
      // Skip dimension extraction if unreadable
    }
  }

  if (Object.keys(manifest).length > 0) {
    console.log(
      `  ~ ${MANIFEST_PATHNAME} (${Object.keys(manifest).length} photos)`,
    );
    if (!dryRun) {
      await put(MANIFEST_PATHNAME, JSON.stringify(manifest), {
        access: "public",
        addRandomSuffix: false,
        allowOverwrite: true,
        contentType: "application/json",
        ...authOpts,
      });
    }
  }

  console.log(dryRun ? "Dry run complete." : "Sync complete.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
