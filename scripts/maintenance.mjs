// Run on the PostgreSQL host with the app environment and pg_dump on PATH.
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import { Pool } from "pg";
const base = process.env.APP_URL || "http://localhost:3000";
if (!process.env.DATABASE_URL || !process.env.MAIL_JOB_SECRET)
  throw Error("Set DATABASE_URL and MAIL_JOB_SECRET");
const pool = new Pool({ connectionString: process.env.DATABASE_URL });
let lastBackup = "";
while (true) {
  try {
    const day = new Date().toLocaleDateString("en-CA", {
      timeZone: "Asia/Ho_Chi_Minh",
    });
    if (lastBackup !== day) {
      await new Promise((resolve, reject) => {
        const p = spawn(process.execPath, ["scripts/backup.mjs"], {
          stdio: "inherit",
        });
        p.on("error", reject);
        p.on("exit", (c) =>
          c === 0 ? resolve() : reject(Error("Backup failed")),
        );
      });
      lastBackup = day;
    }
  } catch (e) {
    console.error("Backup:", e.message);
  }
  try {
    const r = await fetch(new URL("/api/jobs/mail", base), {
      method: "POST",
      headers: { Authorization: "Bearer " + process.env.MAIL_JOB_SECRET },
    });
    if (!r.ok) throw Error(String(r.status));
  } catch (e) {
    console.error("Mail retry:", e.message);
  }
  try {
    const days = Number(process.env.RETENTION_DAYS || 0);
    if (Number.isInteger(days) && days > 0) {
      const c = await pool.connect();
      try {
        await c.query("BEGIN");
        await c.query(
          "DELETE FROM outbox WHERE created_at < now()-$1::int*interval '1 day'",
          [days],
        );
        await c.query(
          "DELETE FROM applications WHERE updated_at < now()-$1::int*interval '1 day'",
          [days],
        );
        await c.query("COMMIT");
      } catch (e) {
        await c.query("ROLLBACK");
        throw e;
      } finally {
        c.release();
      }
    }
  } catch (e) {
    console.error("Retention:", e.message);
  }
  await delay(60000);
}
