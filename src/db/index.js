// ---------------------------------------------------------------------------
// db/index.js — the database layer. Runs in ONE of two modes:
//
//   LOCAL (default):  no setup. Uses Node's built-in SQLite; data lives in
//                     the habari.db file, created automatically.
//   CLOUD (Turso):    set TURSO_DATABASE_URL (+ TURSO_AUTH_TOKEN) and the same
//                     code talks to your hosted Turso database over HTTPS.
//                     Pure HTTP client — nothing to compile. This is what makes
//                     the backend safe to deploy permanently (Render etc.).
//
// Everything is async (await run/get/all) so both modes behave identically.
// ---------------------------------------------------------------------------
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { randomUUID } from "node:crypto";

const __dirname = dirname(fileURLToPath(import.meta.url));
const schema = readFileSync(join(__dirname, "schema.sql"), "utf8");

export const CLOUD = !!process.env.TURSO_DATABASE_URL;
export let run, get, all;

if (CLOUD) {
  // ── CLOUD MODE: Turso over HTTPS ──
  const { createClient } = await import("@libsql/client/web");
  const client = createClient({
    url: process.env.TURSO_DATABASE_URL,
    authToken: process.env.TURSO_AUTH_TOKEN,
  });
  const norm = (res) => res.rows.map((row) => {
    const o = {};
    res.columns.forEach((c, i) => { o[c] = row[i]; });
    return o;
  });
  run = async (sql, ...args) => { await client.execute({ sql, args }); };
  get = async (sql, ...args) => norm(await client.execute({ sql, args }))[0];
  all = async (sql, ...args) => norm(await client.execute({ sql, args }));
  // Create tables (each statement separately — Turso executes one at a time).
  for (const stmt of schema.split(";").map((s) => s.trim()).filter(Boolean)) {
    await client.execute(stmt);
  }
  console.log("[db] CLOUD mode — connected to Turso");
} else {
  // ── LOCAL MODE: built-in SQLite file ──
  const { DatabaseSync } = await import("node:sqlite");
  const DB_PATH = process.env.DB_PATH || join(__dirname, "..", "..", "habari.db");
  const db = new DatabaseSync(DB_PATH);
  db.exec("PRAGMA foreign_keys = ON");
  db.exec(schema);
  run = async (sql, ...args) => db.prepare(sql).run(...args);
  get = async (sql, ...args) => db.prepare(sql).get(...args);
  all = async (sql, ...args) => db.prepare(sql).all(...args);
  console.log(`[db] LOCAL mode — ${DB_PATH}`);
}

export const uid = () => randomUUID();
export const now = () => new Date().toISOString();

export async function eventWithTickets(ev) {
  if (!ev) return null;
  const tickets = await all("SELECT * FROM ticket_types WHERE event_id = ?", ev.id);
  return { ...ev, tickets };
}
