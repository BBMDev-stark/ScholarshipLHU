import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import { randomBytes } from "node:crypto";
if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const live = process.env.FIT_ENABLE_SMTP === "1";
if (
  live &&
  (!process.env.SMTP_HOST || !process.env.SMTP_FROM || !process.env.APP_URL)
)
  throw Error("Thiếu SMTP_HOST, SMTP_FROM hoặc APP_URL");
const jobKey = randomBytes(32).toString("hex");
const cli = createRequire(import.meta.url).resolve("next/dist/bin/next");
const mode = existsSync(".next-release/BUILD_ID") ? "start" : "dev";
const child = spawn(
  process.execPath,
  [cli, mode, "--hostname", "127.0.0.1", "-p", "3000"],
  {
    stdio: "inherit",
    env: {
      ...process.env,
      FIT_LOCAL_DEMO: "1",
      MAIL_JOB_SECRET: jobKey,
      DATABASE_URL: "",
      ADMIN_EMAIL: "",
      ADMIN_PASSWORD: "",
      SMTP_HOST: live ? process.env.SMTP_HOST : "",
      TURNSTILE_SECRET: "",
      APP_URL: live ? process.env.APP_URL : "http://127.0.0.1:3000",
    },
  },
);
const timer = setInterval(async () => {
  try {
    const result = await fetch("http://127.0.0.1:3000/api/jobs/mail", {
      method: "POST",
      headers: { Authorization: "Bearer " + jobKey },
    });
    if (!result.ok) console.error("Lỗi kiểm tra hàng đợi thư", result.status);
  } catch {
    console.error("Chưa kết nối được máy chủ dùng thử.");
  }
}, 60000);
child.on("exit", (code) => {
  clearInterval(timer);
  process.exitCode = code ?? 0;
});
