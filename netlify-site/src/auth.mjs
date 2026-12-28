import { randomInt, scrypt, randomBytes, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { sha } from './store.mjs';

const derive = promisify(scrypt);

export async function hashSecret(secret) {
  const salt = randomBytes(16);
  const key = await derive(String(secret), salt, 32);
  return `${salt.toString('hex')}:${key.toString('hex')}`;
}

export async function checkSecret(secret, stored) {
  // Always do the work, so a missing account takes as long as a wrong password.
  const [salt, key] = (stored ?? `${'00'.repeat(16)}:${'00'.repeat(32)}`).split(':');
  const got = await derive(String(secret), Buffer.from(salt, 'hex'), 32);
  return timingSafeEqual(got, Buffer.from(key, 'hex')) && Boolean(stored);
}

// The original stored a random "keyword" with every sign-up but never used it.
// Here it becomes the recovery code that a password reset must quote.
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const newRecoveryCode = () =>
  Array.from({ length: 12 }, (_, i) => (i && i % 4 === 0 ? '-' : '') + LETTERS[randomInt(LETTERS.length)]).join('');
export const cleanCode = (code) => String(code).toUpperCase().replace(/[^A-Z0-9]/g, '');

// The admin is not a sign-up. It exists only when the site owner sets
// ADMIN_EMAIL and ADMIN_PASSWORD in Netlify's environment variables.
export const MIN_ADMIN_PASSWORD = 12;
export function adminAccount() {
  const email = (process.env.ADMIN_EMAIL ?? '').trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD ?? '';
  if (!email || password.length < MIN_ADMIN_PASSWORD) return null;
  return { email, password, stamp: sha(`admin:${email}:${password}`) };
}
export const sameText = (a, b) => timingSafeEqual(Buffer.from(sha(a)), Buffer.from(sha(b)));
