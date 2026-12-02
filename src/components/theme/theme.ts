export type Theme = "dark" | "light";

export const THEME_STORAGE_KEY = "ivoro-theme";
export const DEFAULT_THEME: Theme = "dark";

// Runs before the page paints, so the saved theme shows without a flash.
export const themeInitScript = `(function(){try{var t=localStorage.getItem("${THEME_STORAGE_KEY}");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t;}catch(e){}})();`;
