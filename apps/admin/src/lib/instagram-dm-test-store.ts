import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { DatabaseSync } from "node:sqlite";

import type { TestConversation } from "@/lib/instagram-dm-meta";

export type TestRun = TestConversation & { id: string; startedAt: number };

type EventState = { status: string; attempts: number };
type StoreGlobal = typeof globalThis & { instagramDmTestDatabase?: DatabaseSync };

function database(): DatabaseSync {
  const shared = globalThis as StoreGlobal;
  if (shared.instagramDmTestDatabase) return shared.instagramDmTestDatabase;

  const db = new DatabaseSync(join(tmpdir(), "mompick-instagram-dm-test.sqlite"));
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA busy_timeout = 5000;
    CREATE TABLE IF NOT EXISTS runs (
      id TEXT PRIMARY KEY,
      account_id TEXT NOT NULL,
      conversation_id TEXT NOT NULL,
      participant_id TEXT NOT NULL,
      username TEXT NOT NULL,
      started_at INTEGER NOT NULL,
      active INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS events (
      id TEXT PRIMARY KEY,
      conversation_id TEXT NOT NULL,
      status TEXT NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS locks (
      conversation_id TEXT PRIMARY KEY,
      owner TEXT NOT NULL,
      expires_at INTEGER NOT NULL
    );
  `);
  shared.instagramDmTestDatabase = db;
  return db;
}

export function startTestRun(username: string, conversation?: TestConversation | null, existingMessageIds: string[] = []): TestRun {
  const db = database();
  const run: TestRun = {
    accountId: conversation?.accountId ?? "",
    conversationId: conversation?.conversationId ?? "",
    participantId: conversation?.participantId ?? "",
    username,
    id: randomUUID(),
    startedAt: Date.now(),
  };
  db.exec("BEGIN IMMEDIATE");
  try {
    db.prepare("UPDATE runs SET active = 0 WHERE active = 1").run();
    db.prepare(`
      INSERT INTO runs (id, account_id, conversation_id, participant_id, username, started_at, active)
      VALUES (?, ?, ?, ?, ?, ?, 1)
    `).run(run.id, run.accountId, run.conversationId, run.participantId, run.username, run.startedAt);
    for (const id of existingMessageIds) {
      db.prepare("INSERT OR IGNORE INTO events (id, conversation_id, status) VALUES (?, ?, 'ignored')").run(id, run.conversationId);
    }
    db.exec("COMMIT");
    return run;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

export function setTestRunConversation(id: string, conversation: TestConversation): void {
  database().prepare(`
    UPDATE runs SET account_id = ?, conversation_id = ?, participant_id = ? WHERE id = ? AND active = 1
  `).run(conversation.accountId, conversation.conversationId, conversation.participantId, id);
}

export function getActiveTestRun(): TestRun | null {
  const result = database().prepare(`
    SELECT id, account_id AS accountId, conversation_id AS conversationId,
           participant_id AS participantId, username, started_at AS startedAt
    FROM runs WHERE active = 1 ORDER BY started_at DESC LIMIT 1
  `).get();
  return result ? result as unknown as TestRun : null;
}

export function stopTestRun(id: string): void {
  database().prepare("UPDATE runs SET active = 0 WHERE id = ?").run(id);
}

export function acquireConversationLock(conversationId: string): string | null {
  const owner = randomUUID();
  const now = Date.now();
  const result = database().prepare(`
    INSERT INTO locks (conversation_id, owner, expires_at) VALUES (?, ?, ?)
    ON CONFLICT(conversation_id) DO UPDATE SET owner = excluded.owner, expires_at = excluded.expires_at
    WHERE locks.expires_at < ?
  `).run(conversationId, owner, now + 300_000, now);
  return result.changes === 1 ? owner : null;
}

export function releaseConversationLock(conversationId: string, owner: string): void {
  database().prepare("DELETE FROM locks WHERE conversation_id = ? AND owner = ?").run(conversationId, owner);
}

export function claimMessages(conversationId: string, messageIds: string[]): { claimed: string[]; needsReview: boolean } {
  const db = database();
  const claimed: string[] = [];
  let needsReview = false;
  db.exec("BEGIN IMMEDIATE");
  try {
    for (const id of messageIds) {
      db.prepare("INSERT OR IGNORE INTO events (id, conversation_id, status) VALUES (?, ?, 'pending')").run(id, conversationId);
      const event = db.prepare("SELECT status, attempts FROM events WHERE id = ?").get(id) as EventState;
      if (event.status === "sending" || event.status === "unknown" || event.status === "failed") {
        needsReview = true;
      } else if (event.status !== "sent" && event.status !== "ignored" && event.attempts < 3) {
        db.prepare("UPDATE events SET status = 'processing', attempts = attempts + 1 WHERE id = ?").run(id);
        claimed.push(id);
      }
    }
    db.exec("COMMIT");
    return { claimed, needsReview };
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

export function setMessageStatus(messageIds: string[], status: "pending" | "retryable" | "sending" | "sent" | "unknown"): boolean {
  const db = database();
  let failed = false;
  db.exec("BEGIN IMMEDIATE");
  try {
    for (const id of messageIds) {
      const event = db.prepare("SELECT status, attempts FROM events WHERE id = ?").get(id) as EventState;
      const nextStatus = status === "retryable" && event.attempts >= 3 ? "failed" : status;
      if (nextStatus === "failed") failed = true;
      const attempts = nextStatus === "pending" ? Math.max(0, event.attempts - 1) : event.attempts;
      db.prepare("UPDATE events SET status = ?, attempts = ? WHERE id = ?").run(nextStatus, attempts, id);
    }
    db.exec("COMMIT");
    return failed;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}
