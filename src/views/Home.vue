<script setup>
  const socialLinks = [
    {
      label: "instagram",
      href: "https://www.instagram.com/ethanimooney",
      starClass: "text-orange",
      linkClass: "text-orange hover:text-blue",
    },
    {
      label: "linkedin",
      href: "https://www.linkedin.com/in/ethanimooney",
      starClass: "text-blue",
      linkClass: "text-blue hover:text-mainText",
    },
    {
      label: "github",
      href: "https://www.github.com/ethanimooney",
      starClass: "",
      linkClass: "hover:text-orange",
    },
  ];
</script>
<template>
  <!-- Main Content -->
  <div class="basis-full">
    <section class="mb-12 flex flex-col tracking-[.05em]">
      <span
        class="text-[50pt] font-bold leading-[.3em] text-orange"
        aria-hidden="true"
        >*</span
      >
      <h1 class="text-[25pt]/9 font-bold text-mainText">ethan mooney</h1>
      <span class="text-[18pt]/7 font-semibold italic text-orange"
        >software engineer</span
      >
      <span class="text-[18pt]/7 font-normal text-blue">photographer</span>
      <span class="text-[18pt]/7 font-semibold text-mainText">coffee fan</span>
    </section>

    <p class="mb-12 text-[18pt] leading-[1.25em]">
      currently @<span class="text-blue">googlemaps</span>, improving the
      navigation experience one pixel at a time- all to get you where you need
      to go
      <span class="italic text-orange">faster, safer, and more reliably</span>
    </p>

    <section class="mb-12">
      <p class="text-[18pt] leading-[1.25em]">
        find me on the internet
        <span class="font-semibold"> @ethanimooney</span>
      </p>
      <nav aria-label="Social links">
        <ul class="flex flex-row flex-wrap gap-4 sm:flex-nowrap">
          <li
            v-for="link in socialLinks"
            :key="link.label"
            class="inline-block text-[16pt] font-bold">
            <span
              class="align-sub text-[25pt]"
              :class="link.starClass"
              aria-hidden="true"
              >*</span
            >
            <a
              :href="link.href"
              rel="noopener noreferrer"
              class="italic"
              :class="link.linkClass"
              >{{ link.label }}</a
            >
          </li>
        </ul>
      </nav>
    </section>

    <section class="mb-12">
      <p class="text-[18pt]">
        take a look at my <span class="text-blue">photography</span>*
      </p>
      <p class="text-[11pt] italic">*please appreciate each photo equally</p>
      <p class="text-[11pt] italic">
        **if you got that reference, we're friends now
      </p>
    </section>
  </div>

  <div class="basis-full">
    <img
      class="h-60 w-full rounded-xl object-cover"
      src="../assets/images/2.webp"
      alt="Featured photography"
      decoding="async" />
    <div
      class="text-right text-[16pt] font-semibold italic text-blue hover:text-mainText">
      <RouterLink to="/images">see more</RouterLink>
    </div>
  </div>
</template>
