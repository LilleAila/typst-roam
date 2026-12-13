declare module "bun" {
  interface Env {
    SOURCE_DIR?: string;

    TYPST_ROAM_NOTES_DIR?: string;
    TYPST_ROAM_PORT?: string;
    TYPST_ROAM_DB_URL?: string;
  }
}
