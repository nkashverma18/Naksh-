import { createCipheriv, createDecipheriv, createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { config } from './env';

export const SESSION_COOKIE = 'vx_session';
export const STATE_COOKIE = 'vx_oauth_state';
export const SESSION_MAX_AGE_S = 7 * 24 * 60 * 60;

export interface SessionData {
  id: string;
  username: string;
  globalName: string | null;
  avatar: string | null;
  /** Discord OAuth access token. Never leaves the server (the cookie is encrypted). */
  accessToken: string;
  /** Expiry, ms since epoch. */
  exp: number;
}

const b64 = (b: Buffer) => b.toString('base64url');
const key = () => createHash('sha256').update(config.sessionSecret()).digest();

/** AES-256-GCM: confidentiality + tamper detection in one cookie value. */
export function seal(data: SessionData): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key(), iv);
  const body = Buffer.concat([cipher.update(JSON.stringify(data), 'utf8'), cipher.final()]);
  return `v1.${b64(iv)}.${b64(cipher.getAuthTag())}.${b64(body)}`;
}

export function unseal(token: string | undefined | null): SessionData | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 4 || parts[0] !== 'v1') return null;
  try {
    const decipher = createDecipheriv('aes-256-gcm', key(), Buffer.from(parts[1], 'base64url'));
    decipher.setAuthTag(Buffer.from(parts[2], 'base64url'));
    const plain = Buffer.concat([decipher.update(Buffer.from(parts[3], 'base64url')), decipher.final()]).toString('utf8');
    const data = JSON.parse(plain) as SessionData;
    if (!data.id || !data.accessToken || typeof data.exp !== 'number' || data.exp < Date.now()) return null;
    return data;
  } catch {
    return null; // wrong key, tampered or malformed
  }
}

export function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export function newState(): string {
  return randomBytes(24).toString('base64url');
}

export function cookieOptions(maxAgeSeconds: number) {
  return {
    httpOnly: true,
    secure: config.isProd(),
    sameSite: 'lax' as const,
    path: '/',
    maxAge: maxAgeSeconds,
  };
}
