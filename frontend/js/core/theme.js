// Light or dark. The choice is saved in the browser; the first visit follows the system. index.html sets it before
// the page is drawn, so there is no flash.
const COLORS = { light: "#fffaf4", dark: "#14100c" };

export function setTheme(theme) {
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", COLORS[theme]);
  try {
    localStorage.setItem("theme", theme);
  } catch {}
}

export const toggleTheme = () => setTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark");
