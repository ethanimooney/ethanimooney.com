<script setup>
  const imageModules = import.meta.glob("../assets/images/*.webp", {
    eager: true,
    import: "default",
  });

  const images = Object.entries(imageModules)
    .sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }))
    .map(([, src], index) => ({
      src,
      alt: `Photography ${index + 1}`,
    }));
</script>
<template>
  <nav aria-label="Breadcrumb" class="mb-4 text-[20pt]/8 tracking-[.03em]">
    <RouterLink to="/" class="font-bold text-mainText hover:text-orange"
      >home</RouterLink
    >
    <span class="font-bold text-orange" aria-hidden="true"> &gt; </span>

    <span class="font-bold text-blue" aria-current="page">photography</span>
  </nav>

  <div class="grow">
    <div class="flex flex-col gap-4">
      <div
        v-for="image in images"
        :key="image.src"
        class="flex items-center justify-center">
        <img
          :src="image.src"
          :alt="image.alt"
          loading="lazy"
          decoding="async"
          class="h-auto max-w-full rounded shadow" />
      </div>
    </div>
  </div>
</template>
