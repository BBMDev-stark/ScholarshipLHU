import { PHASE_DEVELOPMENT_SERVER } from "next/constants.js";

export default (phase) => ({
  distDir: phase === PHASE_DEVELOPMENT_SERVER || process.env.VERCEL === "1"
    ? ".next"
    : ".next-release",
  outputFileTracingIncludes: {
    "/**": ["./lib/schema.sql"],
    "/api/**": ["./public/lhu.png", "./lib/schema.sql"],
  },
  serverExternalPackages: [
    "pg",
    "@electric-sql/pglite",
    "exceljs",
    "jszip",
    "nodemailer",
    "bcryptjs",
    "sanitize-html",
    "unpdf",
  ],
  devIndicators: false,
});
