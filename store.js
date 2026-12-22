// Saves everything as one JSON document: Postgres if DATABASE_URL is set, else a local file.
import fs from "node:fs/promises";
import pg from "pg";

const url = process.env.DATABASE_URL;
const pool = url ? new pg.Pool({ connectionString: url }) : null;
pool?.on("error", (e) => console.error("database:", e.message));

export async function load() {
  if (pool) {
    await pool.query("CREATE TABLE IF NOT EXISTS app_state (id int PRIMARY KEY, data jsonb NOT NULL)");
    const r = await pool.query("SELECT data FROM app_state WHERE id = 1");
    return r.rows[0]?.data ?? { hunts: {} };
  }
  try { return JSON.parse(await fs.readFile("data.json", "utf8")); }
  catch (e) { if (e.code === "ENOENT") return { hunts: {} }; throw e; }
}

let queue = Promise.resolve();
export function save(state) {
  const json = JSON.stringify(state);
  const write = queue.then(() => pool
    ? pool.query("INSERT INTO app_state VALUES (1, $1) ON CONFLICT (id) DO UPDATE SET data = $1", [json])
    : fs.writeFile("data.json", json));
  queue = write.catch((e) => console.error("save failed:", e.message));
  return write;
}
