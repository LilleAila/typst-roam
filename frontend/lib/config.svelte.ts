export interface ViewConfig {
  printLayout: boolean;
  colorScheme: string;
}

const STORAGE_KEY = "typst-roam:view-config";

const defaultConfig: ViewConfig = {
  printLayout: false,
  colorScheme: "default",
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

export const viewConfig = $state<ViewConfig>(loadConfig());

if (typeof localStorage != "undefined") {
  $effect.root(() => {
    $effect(() => {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(viewConfig));
      } catch {}
    });
  });
}
