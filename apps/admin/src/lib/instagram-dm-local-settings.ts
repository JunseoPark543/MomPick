import { DatabaseSync } from "node:sqlite";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { InstagramDmSettings } from "@/lib/instagram-dm-settings";

type LocalGlobal = typeof globalThis & { instagramDmSettingsDatabase?: DatabaseSync };
function database(): DatabaseSync {
  const shared = globalThis as LocalGlobal;
  if (!shared.instagramDmSettingsDatabase) {
    shared.instagramDmSettingsDatabase = new DatabaseSync(join(tmpdir(), "mompick-instagram-dm-settings.sqlite"));
    shared.instagramDmSettingsDatabase.exec("CREATE TABLE IF NOT EXISTS settings (id INTEGER PRIMARY KEY CHECK (id = 1), tone TEXT NOT NULL, guidance TEXT NOT NULL)");
  }
  return shared.instagramDmSettingsDatabase;
}
export function readLocalDmSettings(): InstagramDmSettings | null {
  return database().prepare("SELECT tone, guidance FROM settings WHERE id = 1").get() as InstagramDmSettings | undefined ?? null;
}
export function saveLocalDmSettings(settings: InstagramDmSettings): void {
  database().prepare("INSERT INTO settings (id, tone, guidance) VALUES (1, ?, ?) ON CONFLICT(id) DO UPDATE SET tone = excluded.tone, guidance = excluded.guidance")
    .run(settings.tone, settings.guidance);
}
