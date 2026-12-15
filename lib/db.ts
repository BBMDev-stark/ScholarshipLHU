import { importLhu2026 } from "./lhu2026";
import "server-only";
import fs from "node:fs/promises";
import path from "node:path";
import { randomBytes, createHash } from "node:crypto";
import bcrypt from "bcryptjs";
import { Pool } from "pg";
import { PGlite } from "@electric-sql/pglite";
import { Row } from "./shared";
export type Query = (sql: string, params?: any[]) => Promise<Row[]>;
type DB = { q: Query; tx: <T>(f: (q: Query) => Promise<T>) => Promise<T> };
const g = globalThis as typeof globalThis & { fitDB?: Promise<DB> };
export const secret = () => randomBytes(32).toString("hex");
export const digest = (s: string) =>
  createHash("sha256").update(s).digest("hex");
export async function db() {
  let stage = "schema-file";
  let pendingPool: Pool | undefined;
  return (g.fitDB ??= (async () => {
    let api: DB;
    let schema = await fs.readFile(
      path.join(process.cwd(), "lib/schema.sql"),
      "utf8",
    );
    const connectionString = process.env.DATABASE_URL?.trim();
    stage = "DATABASE_URL";
    if (connectionString) {
      if (!/^postgres(?:ql)?:\/\//i.test(connectionString))
        throw Error("DATABASE_URL phải bắt đầu bằng postgresql:// hoặc postgres://");
      const pool = new Pool({ connectionString });
      pendingPool = pool;
      stage = "postgres-connect";
      api = {
        q: async (s, p) => (await pool.query(s, p)).rows,
        tx: async (f) => {
          const c = await pool.connect();
          try {
            await c.query("BEGIN");
            const out = await f(async (s, p) => (await c.query(s, p)).rows);
            await c.query("COMMIT");
            return out;
          } catch (e) {
            await c.query("ROLLBACK");
            throw e;
          } finally {
            c.release();
          }
        },
      };
    } else {
      if (
        process.env.NODE_ENV === "production" &&
        process.env.FIT_LOCAL_DEMO !== "1"
      )
        throw Error("Thiếu DATABASE_URL");
      const localDir = process.env.FIT_DATA_DIR || ".data";
      await fs.mkdir(localDir, { recursive: true });
      const pg = new PGlite(path.resolve(localDir, "pg"));
      stage = "local-schema";
      await pg.exec(schema);
      api = {
        q: async (s, p) => (await pg.query<Row>(s, p)).rows,
        tx: (f) =>
          pg.transaction((t) =>
            f(async (s, p) => (await t.query<Row>(s, p)).rows),
          ),
      };
    }
    await api.tx(async (q) => {
      if (pendingPool) {
        // Serialize schema changes and bootstrap across concurrent serverless starts.
        stage = "postgres-schema";
        await q("SELECT pg_advisory_xact_lock(4602026)");
        await q(schema);
      }
      stage = "catalogs";
      const defaults: string[][] = [];
      for (const [kind, items] of Object.entries({
        category: {
          NOI_BO: "Nội bộ Khoa / Trường",
          KHO_KHAN: "Hoàn cảnh khó khăn",
          THANH_TICH: "Thành tích",
          QUOC_TE: "Quốc tế",
        },
        major: { ATTT:"An toàn thông tin", AI:"Trí tuệ nhân tạo", TMDT:"Thương mại điện tử", TTĐPT:"Truyền thông đa phương tiện", CNTT: "Công nghệ thông tin", KT: "Kỹ thuật phần mềm" },
        cohort: Object.fromEntries(
          ["K22", "K23", "K24", "K25", "K26"].map((k) => [k, k]),
        ),
        class: { "23AI111": "23AI111" },
      }))
        for (const [code, name] of Object.entries(items))
          defaults.push([kind, code, name]);
      await q(
        "INSERT INTO catalogs(kind,code,name) VALUES " +
          defaults.map((_, i) => `($${3*i+1},$${3*i+2},$${3*i+3})`).join(",") +
          " ON CONFLICT DO NOTHING",
        defaults.flat(),
      );
      await q("INSERT INTO settings VALUES (1,$1) ON CONFLICT DO NOTHING", [
        JSON.stringify({
          faculty: "Khoa Công nghệ thông tin",
          captcha: !!(process.env.TURNSTILE_SECRET && process.env.TURNSTILE_SITE_KEY),
          notify: true,
          confirmation: "Đơn {code} cho học bổng {title} đã được tiếp nhận.",
          status_template: "Đơn {code}: {status}. {note}",
        }),
      ]);
      stage = "admin";
      if (!(await q("SELECT id FROM admins LIMIT 1")).length) {
        let email = process.env.ADMIN_EMAIL,
          password = process.env.ADMIN_PASSWORD;
        if (!process.env.DATABASE_URL && !password) {
          email = "admin@fit.local";
          password = secret().slice(0, 20);
          await fs.writeFile(
            path.join(process.env.FIT_DATA_DIR || ".data", "admin-local.txt"),
            email + "\n" + password + "\n",
            { mode: 0o600 },
          );
        }
        if (email && password) {
          if (password.length < 12)
            throw Error("Mật khẩu quản trị phải có ít nhất 12 ký tự");
          await q(
            "INSERT INTO admins(email,name,hash,role) VALUES($1,$2,$3,'ADMIN') ON CONFLICT DO NOTHING",
            [
              email.toLowerCase(),
              "Quản trị Khoa",
              await bcrypt.hash(password, 12),
            ],
          );
        }
      }
      stage = "scholarships";
      if (
        process.env.FIT_LHU_2026 === "1" ||
        (!process.env.DATABASE_URL && !process.env.FIT_DATA_DIR)
      ) {
        await importLhu2026(q);
      } else if (!process.env.DATABASE_URL) {
        const nine =
          !process.env.SMTP_HOST &&
          (!process.env.FIT_DATA_DIR || process.env.FIT_DEMO_NINE === "1");
        const existing = await q(
          "SELECT slug,publication,deleted, data->>'demo' AS demo FROM scholarships LIMIT 5",
        );
        if (
          existing.length &&
          !(
            nine &&
            existing.length === 4 &&
            existing.every(
              (r) =>
                r.demo === "true" &&
                /^hoc-bong-mau-[1-4]$/.test(r.slug) &&
                !r.deleted &&
                r.publication === "PUBLISHED",
            )
          )
        )
          return;
        const examples = [
          ["THANH_TICH", "Học bổng Tài năng công nghệ", 10000000, 10],
          ["NOI_BO", "Học bổng Khuyến khích học tập", 5000000, 20],
          ["KHO_KHAN", "Học bổng Tiếp sức đến trường", 7000000, 15],
          ["QUOC_TE", "Học bổng Giao lưu học thuật quốc tế", 15000000, 5],
          ["NOI_BO", "Học bổng Nữ sinh công nghệ", 6000000, 8],
          ["THANH_TICH", "Học bổng Ươm mầm sáng tạo", 8000000, 5],
          ["NOI_BO", "Học bổng Nghiên cứu khoa học", 9000000, 6],
          ["THANH_TICH", "Học bổng An toàn thông tin", 12000000, 4],
          ["KHO_KHAN", "Học bổng Đồng hành sinh viên", 4000000, 12],
        ] as const;
        for (const [i, [cat, title, value, quota]] of examples
          .slice(0, nine ? 9 : 4)
          .entries()) {
          if (i < existing.length) continue;
          await q(
            "INSERT INTO scholarships(slug,title,category,year,publication,open_at,deadline_at,published_at,data) VALUES($1,$2,$3,$4,'PUBLISHED',now()-interval '2 days',now()+$5::int*interval '1 day',now(),$6)",
            [
              "hoc-bong-mau-" + (i + 1),
              title,
              cat,
              "2026-2027",
              8 + i * 6,
              JSON.stringify({
                demo: true,
                sponsor: "Khoa Công nghệ thông tin",
                description:
                  "<p>Dữ liệu minh họa để trải nghiệm quy trình đăng ký và xét học bổng.</p>",
                amount_value: value,
                quota,
                eligibility: "Sinh viên Khoa Công nghệ thông tin.",
                required_docs: "Bảng điểm và các minh chứng liên quan.",
                cycle: "HANG_NAM",
                form_config: {
                  gpa: { show: true, required: true },
                  files: { show: true },
                },
                questions: [],
                majors: [],
                cohorts: [],
              }),
            ],
          );
        }
      }
    });
    return api;
  })().catch((e) => {
    console.error("FIT DB initialization", { stage, code: e?.code ?? "INIT_FAILED" });
    if (pendingPool) void pendingPool.end().catch(() => {});
    delete g.fitDB;
    throw e;
  }));
}
export const flatten = (r: Row) =>
  ({ ...r.data, ...r, data: undefined }) as Row;
export async function config(q: Query) {
  return (await q("SELECT data FROM settings WHERE id=1"))[0].data as Row;
}
