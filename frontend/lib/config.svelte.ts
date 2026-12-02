export interface ViewConfig {
  printLayout: boolean;
  colorScheme: string;
}

export const viewConfig = $state({
  printLayout: false,
  colorScheme: "default",
});
