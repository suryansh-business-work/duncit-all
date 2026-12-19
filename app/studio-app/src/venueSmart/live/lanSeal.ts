import {
  AESEncryptionKey,
  AESSealedData,
  aesDecryptAsync,
  aesEncryptAsync,
  getRandomBytes,
} from 'expo-crypto';

const KEY_BYTES = 32;

/** A fresh 256-bit key as 64 hex characters, made each time a camera phone opens its camera. */
export const newLanKey = (): string =>
  Array.from(getRandomBytes(KEY_BYTES), (byte) => byte.toString(16).padStart(2, '0')).join('');

/**
 * Locks and opens everything that crosses the venue's Wi-Fi (AES-256-GCM).
 * Others on that Wi-Fi can neither see the picture nor put one in its place:
 * only someone Duncit allows to watch is given the key.
 */
export interface LanSeal {
  seal: (bytes: Uint8Array) => Promise<Uint8Array>;
  /** A short text (a camera's id), and back. Throws when the key is not the same one. */
  sealText: (text: string) => Promise<Uint8Array>;
  openText: (sealed: Uint8Array) => Promise<string>;
  /** A picture's bytes as base64, the way an image takes them. */
  openBase64: (sealed: Uint8Array) => Promise<string>;
}

export async function lanSealOf(keyHex: string): Promise<LanSeal> {
  const key = await AESEncryptionKey.import(keyHex, 'hex');
  const seal = async (bytes: Uint8Array) => (await aesEncryptAsync(bytes, key)).combined();
  const opened = (sealed: Uint8Array) => AESSealedData.fromCombined(sealed);
  return {
    seal,
    sealText: (text) => seal(Uint8Array.from(text, (letter) => letter.charCodeAt(0))),
    openText: async (sealed) =>
      String.fromCharCode(...(await aesDecryptAsync(opened(sealed), key))),
    openBase64: (sealed) => aesDecryptAsync(opened(sealed), key, { output: 'base64' }),
  };
}
