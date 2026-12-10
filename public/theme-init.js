(() => {
  try {
    const saved = localStorage.getItem("eim-mode");
    const theme =
      saved === "dark" || saved === "light" || saved === "system"
        ? saved
        : "system";
    const prefersDark = window.matchMedia(
      "(prefers-color-scheme: dark)",
    ).matches;
    const mode = theme === "system" ? (prefersDark ? "dark" : "light") : theme;
    document.documentElement.dataset.theme = theme;
    document.documentElement.dataset.mode = mode;
  } catch {}
})();
