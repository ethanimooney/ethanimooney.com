<script setup></script>

<template>
  <div class="mx-auto my-6 max-w-xs sm:max-w-sm md:max-w-lg">
    <header
      class="mb-[7rem] text-right text-[30pt] font-bold tracking-wide md:mb-[5rem]">
      <RouterLink to="/"
        >eim<span class="text-orange" aria-hidden="true">*</span></RouterLink
      >
    </header>

    <main class="flex flex-col">
      <RouterView />
    </main>
  </div>
</template>
