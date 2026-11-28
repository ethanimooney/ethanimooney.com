# ethanimooney.com

Personal website and photography portfolio built with [Astro](https://astro.build) and [Tailwind CSS v4](https://tailwindcss.com), deployed on [Vercel](https://vercel.com).

## Requirements

- Node.js 26 LTS (see `.node-version`)

## Commands

| Command           | Action                           |
| :---------------- | :------------------------------- |
| `npm run dev`     | Start local dev server           |
| `npm run build`   | Build static site to `./dist/`   |
| `npm run preview` | Preview production build locally |
| `npm run format`  | Format codebase with Prettier    |

## Adding Photos

Drop `.webp`, `.jpg`, or `.png` files into `src/assets/images/`. The photography gallery (`src/pages/images.astro`) auto-discovers and optimizes them at build time.
