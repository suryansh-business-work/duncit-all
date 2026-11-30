import { GraphQLError } from 'graphql';

/** The bits of input checking every managed upload shares. */

export const badUploadInput = (field: string, message: string): GraphQLError =>
  new GraphQLError(`${field}: ${message}`, { extensions: { code: 'BAD_USER_INPUT', field } });

export const uploadText = (value: string | null | undefined, max = 500): string => (value ?? '').trim().slice(0, max);

/**
 * A file name as it may be stored: the last path segment only, nothing but word
 * characters, dots and dashes, never a leading dot. Empty when nothing is left.
 */
export function cleanFileName(name: string | null | undefined): string {
  const path = (name ?? '').trim().replaceAll('\\', '/');
  return path
    .slice(path.lastIndexOf('/') + 1)
    .replace(/[^\w.-]/g, '_')
    .replace(/^\.+/, '')
    .slice(-120);
}

const BASE64 = /^[A-Za-z0-9+/]*={0,2}$/;

/** A file sent as base64 (optionally as a data: URL), decoded and held to `maxBytes`. */
export function decodeBase64(field: string, value: string, maxBytes: number): Buffer {
  const comma = value.startsWith('data:') ? value.indexOf(',') : -1;
  const body = value.slice(comma + 1).replace(/\s+/g, '');
  if (!body) throw badUploadInput(field, 'The content is empty.');
  const padding = body.indexOf('=');
  const length = padding === -1 ? body.length : padding;
  if (!BASE64.test(body) || length % 4 === 1) {
    throw badUploadInput(field, 'Send the content as base64. It is cut short or has characters that are not base64.');
  }
  if ((body.length * 3) / 4 > maxBytes + 2) {
    throw badUploadInput(field, `Send at most ${Math.floor(maxBytes / (1024 * 1024))} MB at a time.`);
  }
  return Buffer.from(body, 'base64');
}
