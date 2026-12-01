import { createCipheriv, createDecipheriv, createHash, hkdfSync, randomBytes } from 'node:crypto';

/**
 * The credential vault's cipher: AES-256-GCM, a fresh nonce per value, and the
 * account's id bound in as associated data — a sealed password copied onto
 * another account's row does not open there.
 *
 * Keys live in the server's environment, never in the database beside what they
 * protect. `SIMULATOR_VAULT_KEYS` is a comma-separated ring, newest first (each
 * 32 bytes, base64 or hex): the first seals, all of them open, so a key is
 * rotated by putting a new one in front and re-sealing. With no ring the key is
 * derived from JWT_SECRET, which never opens a value sealed on another stack.
 *
 * Stored form: `sv1:<key id>:<nonce>:<tag>:<ciphertext>`.
 */

const VERSION = 'sv1';
const ALGORITHM = 'aes-256-gcm';
const KEY_BYTES = 32;
const NONCE_BYTES = 12;
const TAG_BYTES = 16;
const HKDF_SALT = 'duncit-simulator-vault';

interface VaultKey {
  id: string;
  key: Buffer;
}

function decodeKey(raw: string): Buffer {
  const key = /^[0-9a-fA-F]{64}$/.test(raw) ? Buffer.from(raw, 'hex') : Buffer.from(raw, 'base64');
  if (key.length !== KEY_BYTES) throw new Error('SIMULATOR_VAULT_KEYS must be 32-byte keys, written as base64 or hex');
  return key;
}

const keyId = (key: Buffer): string => createHash('sha256').update(key).digest('hex').slice(0, 8);

function ring(): VaultKey[] {
  const configured = (process.env.SIMULATOR_VAULT_KEYS ?? '').split(',').map((part) => part.trim()).filter(Boolean);
  const keys = configured.map(decodeKey);
  const secret = process.env.JWT_SECRET ?? '';
  if (secret) keys.push(Buffer.from(hkdfSync('sha256', secret, HKDF_SALT, VERSION, KEY_BYTES)));
  if (keys.length === 0) throw new Error('The simulator vault has no key: set SIMULATOR_VAULT_KEYS or JWT_SECRET');
  return keys.map((key) => ({ id: keyId(key), key }));
}

/** Whether the vault has a key of its own rather than the derived one. */
export const hasDedicatedVaultKey = (): boolean => Boolean((process.env.SIMULATOR_VAULT_KEYS ?? '').trim());

/** The id of the key new values are sealed with. */
export const currentVaultKeyId = (): string => ring()[0].id;

/** The id of the key a stored value was sealed with; '' when it is not a sealed value. */
export const vaultKeyIdOf = (stored: string): string => (stored.startsWith(`${VERSION}:`) ? stored.split(':')[1] : '');

const aad = (accountId: string, field: string): Buffer => Buffer.from(`${accountId}:${field}`);

export function sealVaultValue(plain: string, accountId: string, field: string): string {
  if (!plain) return '';
  const [{ id, key }] = ring();
  const nonce = randomBytes(NONCE_BYTES);
  const cipher = createCipheriv(ALGORITHM, key, nonce, { authTagLength: TAG_BYTES });
  cipher.setAAD(aad(accountId, field));
  const ciphertext = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  return [VERSION, id, nonce.toString('base64'), cipher.getAuthTag().toString('base64'), ciphertext.toString('base64')].join(':');
}

const cannotOpen = () => new Error('A stored sign-in detail could not be opened — it was sealed with another key or altered');

export function openVaultValue(stored: string, accountId: string, field: string): string {
  if (!stored) return '';
  const [version, id, nonce, tag, ciphertext] = stored.split(':');
  const held = ring().find((entry) => entry.id === id);
  if (version !== VERSION || !held || !nonce || !tag || !ciphertext) throw cannotOpen();
  try {
    const decipher = createDecipheriv(ALGORITHM, held.key, Buffer.from(nonce, 'base64'), { authTagLength: TAG_BYTES });
    decipher.setAAD(aad(accountId, field));
    decipher.setAuthTag(Buffer.from(tag, 'base64'));
    return Buffer.concat([decipher.update(Buffer.from(ciphertext, 'base64')), decipher.final()]).toString('utf8');
  } catch {
    throw cannotOpen();
  }
}
