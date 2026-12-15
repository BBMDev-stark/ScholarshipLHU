export function allowedOrigin(origin: string, host: string | null, fallback: string) {
  let source: URL;
  try {
    source = new URL(origin);
  } catch {
    return false;
  }
  if (!["https:", "http:"].includes(source.protocol) || source.origin !== origin)
    return false;

  const env = process.env;
  const configured = env.APP_URL?.trim();
  if (configured) {
    try {
      if (new URL(configured).origin === origin) return true;
    } catch {
      // A malformed APP_URL must never authorize an arbitrary origin.
    }
  } else if (fallback === origin) return true;

  if (source.host !== host?.toLowerCase()) return false;
  if (env.VERCEL === "1") {
    const domains = [env.VERCEL_URL, env.VERCEL_BRANCH_URL];
    if (env.VERCEL_ENV === "production")
      domains.push(env.VERCEL_PROJECT_PRODUCTION_URL);
    return domains.some(domain => domain && origin === "https://" + domain.toLowerCase());
  }
  return !env.DATABASE_URL && ["127.0.0.1", "localhost"].includes(source.hostname);
}
