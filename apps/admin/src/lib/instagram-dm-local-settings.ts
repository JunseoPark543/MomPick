import { DatabaseSync } from "node:sqlite";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DEFAULT_DM_MODEL, type InstagramDmSettings } from "@/lib/instagram-dm-settings";

type LocalGlobal = typeof globalThis & { instagramDmSettingsDatabase?: DatabaseSync };
function database(): DatabaseSync {
  const shared = globalThis as LocalGlobal;
  if (!shared.instagramDmSettingsDatabase) {
    shared.instagramDmSettingsDatabase = new DatabaseSync(join(tmpdir(), "mompick-instagram-dm-settings.sqlite"));
  }
  shared.instagramDmSettingsDatabase.exec(`
    CREATE TABLE IF NOT EXISTS settings (id INTEGER PRIMARY KEY CHECK (id = 1), tone TEXT NOT NULL, guidance TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS control (id INTEGER PRIMARY KEY CHECK (id = 1), enabled INTEGER NOT NULL DEFAULT 0 CHECK (enabled IN (0, 1)));
    INSERT OR IGNORE INTO control (id, enabled) VALUES (1, 0);
  `);
  const columns = shared.instagramDmSettingsDatabase.prepare("PRAGMA table_info(settings)").all() as { name: string }[];
  if (!columns.some((column) => column.name === "model")) {
    shared.instagramDmSettingsDatabase.exec(`ALTER TABLE settings ADD COLUMN model TEXT NOT NULL DEFAULT '${DEFAULT_DM_MODEL}'`);
  }
  return shared.instagramDmSettingsDatabase;
}
export function readLocalDmSettings(): InstagramDmSettings | null {
  return database().prepare("SELECT tone, guidance, model FROM settings WHERE id = 1").get() as InstagramDmSettings | undefined ?? null;
}
export function saveLocalDmSettings(settings: InstagramDmSettings): void {
  database().prepare("INSERT INTO settings (id, tone, guidance, model) VALUES (1, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET tone = excluded.tone, guidance = excluded.guidance, model = excluded.model")
    .run(settings.tone, settings.guidance, settings.model);
}
export function readLocalAutoReplyEnabled(): boolean {
  const row = database().prepare("SELECT enabled FROM control WHERE id = 1").get() as { enabled: number } | undefined;
  return row?.enabled === 1;
}
export function setLocalAutoReplyEnabled(enabled: boolean): void {
  database().prepare("UPDATE control SET enabled = ? WHERE id = 1").run(enabled ? 1 : 0);
}
