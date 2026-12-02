# ethanimooney.com

Personal website and photography portfolio built with [Astro](https://astro.build), [Tailwind CSS v4](https://tailwindcss.com), and [Vercel Blob](https://vercel.com/docs/storage/vercel-blob), deployed on [Vercel](https://vercel.com).

## Requirements

- Node.js 26 LTS (see `.node-version`)

## Commands

| Command                           | Action                                       |
| :-------------------------------- | :------------------------------------------- |
| `npm run dev`                     | Start local dev server                       |
| `npm run build`                   | Build site for Vercel                        |
| `npm run preview`                 | Preview production build locally             |
| `npm run format`                  | Format codebase with Prettier                |
| `npm run sync-photos -- <folder>` | Sync a local Lightroom export folder to Blob |

## Managing Photos (Lightroom Cloud → Vercel Blob)

Photos are served dynamically from the connected **Vercel Blob** store (`ethanimooney-photos-blob`) with 60s Vercel ISR edge caching and automatic Vercel Image Optimization (AVIF/WebP). Local dev falls back to `src/assets/images/` when Blob credentials aren't set.

**Option A — Upload in the Vercel Dashboard:**
Export from Lightroom Cloud (`2400px` long edge, sRGB, JPEG/WebP @ 85%) and drag-and-drop into `images/` in the Vercel Blob store. Changes appear live within ~60 seconds with no redeploy.

**Option B — Sync a local Lightroom export folder:**

```bash
vercel env pull .env.local
npm run sync-photos -- ~/Pictures/website --dry-run
npm run sync-photos -- ~/Pictures/website
```
