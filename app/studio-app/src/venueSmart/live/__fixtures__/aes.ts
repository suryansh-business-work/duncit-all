import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

const IV = 12;
const TAG = 16;

interface Sealed {
  combined: () => Promise<Uint8Array>;
}

/** expo-crypto's AES-256-GCM, done for real by Node: a wrong key or a changed byte is refused here too. */
export const nodeAes = {
  getRandomBytes: (count: number) => new Uint8Array(randomBytes(count)),
  AESEncryptionKey: { import: (hex: string) => Promise.resolve(Buffer.from(hex, 'hex')) },
  AESSealedData: { fromCombined: (sealed: Uint8Array) => sealed },
  aesEncryptAsync: (bytes: Uint8Array, key: Buffer): Promise<Sealed> => {
    const iv = randomBytes(IV);
    const cipher = createCipheriv('aes-256-gcm', key, iv);
    const body = Buffer.concat([cipher.update(bytes), cipher.final()]);
    const whole = new Uint8Array(Buffer.concat([iv, body, cipher.getAuthTag()]));
    return Promise.resolve({ combined: () => Promise.resolve(whole) });
  },
  // A refusal (wrong key, changed byte) is thrown inside the promise, so it rejects as the phone's does.
  aesDecryptAsync: (sealed: Uint8Array, key: Buffer, options?: { output: 'base64' }) =>
    new Promise<string | Uint8Array>((resolve) => {
      const decipher = createDecipheriv('aes-256-gcm', key, sealed.slice(0, IV));
      decipher.setAuthTag(sealed.slice(-TAG));
      const body = Buffer.concat([decipher.update(sealed.slice(IV, -TAG)), decipher.final()]);
      resolve(options ? body.toString('base64') : new Uint8Array(body));
    }),
};
