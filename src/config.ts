import { resolve } from "node:path";

const optionalStringToInt = (x: string | undefined): number | null => {
  if (!x) return null;
  const trimmed = x.trim();
  if (!/^[+-]?\d+$/.test(trimmed)) return null;
  const n = Number(trimmed);
  return Number.isSafeInteger(n) ? n : null;
};

// TODO: also read config file and add better defaults
export const NOTES_DIR = resolve(Bun.env.TYPST_ROAM_NOTES_DIR ?? "./notes");
export const DB_URL = resolve(Bun.env.TYPST_ROAM_DB_URL ?? "./dev.sqlite3");
export const PORT = optionalStringToInt(Bun.env.TYPST_ROAM_PORT) ?? 8765;
