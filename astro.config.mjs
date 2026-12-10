import { defineConfig } from "astro/config";
import vercel from "@astrojs/vercel";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  site: "https://www.ethanimooney.com",
  adapter: vercel({
    imageService: true,
    imagesConfig: {
      sizes: [384, 640, 828, 1200, 1920],
      domains: [],
      remotePatterns: [
        {
          protocol: "https",
          hostname: "**.public.blob.vercel-storage.com",
        },
      ],
      formats: ["image/avif", "image/webp"],
    },
    isr: {
      expiration: 3600,
    },
  }),
  vite: {
    plugins: [tailwindcss()],
    build: {
      assetsInlineLimit: 0,
    },
  },
});
