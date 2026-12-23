/** Server-only configuration, read lazily so `next build` works without secrets. */
function need(name: string): string {
  const v = process.env[name]?.trim();
  if (!v) throw new Error(`Missing environment variable: ${name}`);
  return v;
}

export const config = {
  clientId: () => need('DISCORD_CLIENT_ID'),
  clientSecret: () => need('DISCORD_CLIENT_SECRET'),
  redirectUri: () => {
    const explicit = process.env.DISCORD_REDIRECT_URI?.trim();
    if (explicit) return explicit;
    // Vercel exposes the project's stable production domain (not the per-deployment address).
    const prod = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
    if (prod) return `https://${prod}/api/auth/callback`;
    throw new Error('Missing environment variable: DISCORD_REDIRECT_URI');
  },
  redirectUriSource: (): 'env' | 'vercel' | 'none' =>
    process.env.DISCORD_REDIRECT_URI?.trim() ? 'env' : process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim() ? 'vercel' : 'none',
  sessionSecret: () => {
    const s = need('SESSION_SECRET');
    if (s.length < 32) throw new Error('SESSION_SECRET must be at least 32 characters.');
    return s;
  },
  tursoUrl: () => process.env.TURSO_DATABASE_URL?.trim() || null,
  tursoToken: () => process.env.TURSO_AUTH_TOKEN?.trim() || null,
  botToken: () => process.env.DISCORD_BOT_TOKEN?.trim() || null,
  isProd: () => process.env.NODE_ENV === 'production',
};
