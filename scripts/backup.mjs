import { spawn } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
if (!process.env.DATABASE_URL) throw Error("DATABASE_URL is required");
const dir = path.resolve(process.env.BACKUP_DIR || ".data/backups");
await fs.mkdir(dir, { recursive: true });
const stamp = new Date().toISOString().replace(/[:.]/g, "-"),
  out = path.join(dir, "fit-" + stamp + ".dump");
const url = new URL(process.env.DATABASE_URL);
await new Promise((resolve, reject) => {
  const p = spawn("pg_dump", ["-Fc", "-f", out + ".part"], {
    stdio: "inherit",
    env: {
      ...process.env,
      PGHOST: url.hostname,
      PGPORT: url.port || "5432",
      PGDATABASE: decodeURIComponent(url.pathname.slice(1)),
      PGUSER: decodeURIComponent(url.username),
      PGPASSWORD: decodeURIComponent(url.password),
      PGSSLMODE:
        url.searchParams.get("sslmode") || process.env.PGSSLMODE || "prefer",
    },
  });
  p.on("error", reject);
  p.on("exit", (code) =>
    code === 0 ? resolve() : reject(Error("pg_dump failed")),
  );
});
await fs.rename(out + ".part", out);
const files = (await fs.readdir(dir))
  .filter((n) => /^fit-[\dTZ-]+\.dump$/.test(n))
  .sort()
  .reverse();
for (const name of files.slice(30)) await fs.unlink(path.join(dir, name));
