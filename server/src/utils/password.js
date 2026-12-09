import { HttpError } from './helpers.js';

export const MIN_PASSWORD = 8;

// Passwords people use most often: guessed first by anyone trying to break in
const COMMON = new Set(
  `12345678 123456789 1234567890 0123456789 87654321 11111111 00000000 12341234 11223344 1q2w3e4r 1qaz2wsx qwertyui qwerty123
  password password1 password123 passw0rd p@ssword p@ssw0rd admin123 admin1234 administrator welcome1 welcome123 letmein1 iloveyou
  abcd1234 abc12345 asdfghjk zxcvbnm1 bangladesh bangladesh1 dhaka1234 medidesk medidesk1 medidesk123 medidesk@123 medical123 doctor123
  change123 changeme default1 superadmin 123123123 112233445 99999999 88888888 12121212 iloveyou1 qwerty12 qazwsxedc`.split(/\s+/)
);

/** Throws a clear message if the password is too weak. Used whenever a password is set or changed. */
export function checkPassword(pw, { email = '', name = '' } = {}) {
  const p = String(pw || '');
  if (p.length < MIN_PASSWORD) throw new HttpError(400, `Password must be at least ${MIN_PASSWORD} characters`);
  if (p.length > 128) throw new HttpError(400, 'Password is too long');
  const low = p.toLowerCase();
  if (COMMON.has(low)) throw new HttpError(400, 'This password is too common. Choose a harder one.');
  if (/^(.)\1+$/.test(p) || /^\d+$/.test(p)) throw new HttpError(400, 'Use letters too, not only numbers or one repeated character');
  const local = String(email).toLowerCase().split('@')[0];
  if (local.length >= 4 && low.includes(local)) throw new HttpError(400, 'Password must not contain your email name');
  const first = String(name).toLowerCase().split(/\s+/).find((w) => w.length >= 4);
  if (first && low.includes(first)) throw new HttpError(400, 'Password must not contain your name');
}
