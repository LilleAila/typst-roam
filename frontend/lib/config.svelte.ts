type ColorScheme = "light" | "gruvbox-dark";

export interface ViewConfig {
  printLayout: boolean;
  colorScheme: ColorScheme;
}

const STORAGE_KEY = "typst-roam:view-config";

const defaultConfig: ViewConfig = {
  printLayout: false,
  colorScheme: "light",
};

function loadConfig(): ViewConfig {
  if (typeof localStorage == "undefined") return defaultConfig;

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultConfig;

    const parsed = JSON.parse(raw) as Partial<ViewConfig>;
    return {
      printLayout: parsed.printLayout ?? defaultConfig.printLayout,
      colorScheme: parsed.colorScheme ?? defaultConfig.colorScheme,
    };
  } catch {
    return defaultConfig;
  }
}

function applyTheme(theme: ColorScheme) {
  const root = document.documentElement;
  root.setAttribute("data-theme", theme);
  root.style.colorScheme = theme == "gruvbox-dark" ? "dark" : "light";
}

export const viewConfig = $state<ViewConfig>(loadConfig());

if (typeof localStorage != "undefined") {
  $effect.root(() => {
    $effect(() => {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(viewConfig));
        applyTheme(viewConfig.colorScheme);
      } catch {}
    });
  });
}
