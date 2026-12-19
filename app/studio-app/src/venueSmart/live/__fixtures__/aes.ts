import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

const IV = 12;
const TAG = 16;

interface Sealed {
  combined: () => Promise<Uint8Array>;
}

/** expo-crypto's AES-256-GCM, done for real by Node: a wrong key or a changed byte is refused here too. */
export const nodeAes = {
  getRandomBytes: (count: number) => new Uint8Array(randomBytes(count)),
  AESEncryptionKey: { import: async (hex: string) => Buffer.from(hex, 'hex') },
  AESSealedData: { fromCombined: (sealed: Uint8Array) => sealed },
  aesEncryptAsync: async (bytes: Uint8Array, key: Buffer): Promise<Sealed> => {
    const iv = randomBytes(IV);
    const cipher = createCipheriv('aes-256-gcm', key, iv);
    const body = Buffer.concat([cipher.update(bytes), cipher.final()]);
    const whole = new Uint8Array(Buffer.concat([iv, body, cipher.getAuthTag()]));
    return { combined: async () => whole };
  },
  aesDecryptAsync: async (sealed: Uint8Array, key: Buffer, options?: { output: 'base64' }) => {
    const decipher = createDecipheriv('aes-256-gcm', key, sealed.slice(0, IV));
    decipher.setAuthTag(sealed.slice(-TAG));
    const body = Buffer.concat([decipher.update(sealed.slice(IV, -TAG)), decipher.final()]);
    return options ? body.toString('base64') : new Uint8Array(body);
  },
};
