import * as bcrypt from 'bcrypt';
import { createHash, timingSafeEqual } from 'crypto';

// ACC-01: at least 8 characters with at least one letter and one digit
export const PASSWORD_REGEX = /^(?=.*[A-Za-z])(?=.*\d).{8,}$/;
export const PASSWORD_RULE_MESSAGE =
  'Password must be at least 8 characters and contain at least one letter and one digit';
// bcrypt only uses the first 72 bytes
export const PASSWORD_MAX_LENGTH = 72;

const BCRYPT_ROUNDS = 10;

// GEN-13: passwords are stored only as salted bcrypt hashes
export function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, BCRYPT_ROUNDS);
}

export function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

// Refresh tokens are long, so they are stored as SHA-256 (bcrypt would truncate them)
export function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

export function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  return bufA.length === bufB.length && timingSafeEqual(bufA, bufB);
}