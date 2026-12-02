#!/usr/bin/env node
import { readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";
import { parseArgs } from "node:util";
import { del, list, put } from "@vercel/blob";

const IMAGE_EXTENSIONS = /\.(jpe?g|png|webp|avif)$/i;
const PREFIX = "images/";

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

  console.log(dryRun ? "Dry run complete." : "Sync complete.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
