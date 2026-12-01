import { randomBytes } from 'node:crypto';
import bcrypt from 'bcrypt';

const BCRYPT_COST = 10;
const TEMPORARY_BYTES = 12;

/** Hashes a password for storage. */
export function hashPassword(password) {
  return bcrypt.hash(password, BCRYPT_COST);
}

/** Creates a random password that an admin hands over once. */
export function createTemporaryPassword() {
  return randomBytes(TEMPORARY_BYTES).toString('base64url');
}
