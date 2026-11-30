import fsp from 'node:fs/promises';
import { GraphQLError } from 'graphql';
import { extensionForMime, extensionOf, mimeFromFileName } from './mediaKind';

/**
 * What a file really is, read from its first bytes rather than from the name or
 * the type it was sent with — both are text anybody can write.
 *
 * Used by every upload an operator, a script or an AI client makes through the
 * Uploads console's own paths (upload links, content uploads, imports, chunked
 * uploads): a file whose bytes do not match its name is refused, and so is
 * anything that runs — a program, a script, a web page, an SVG.
 */

/** How much of a file the check reads. */
export const SIGNATURE_BYTES = 4096;

/** The detected family → the extensions a file of it may carry. The first is the one given to a nameless file. */
const FAMILY_EXTENSIONS = {
  jpeg: ['jpg', 'jpeg'],
  png: ['png'],
  gif: ['gif'],
  webp: ['webp'],
  bmp: ['bmp'],
  avif: ['avif'],
  heif: ['heic', 'heif'],
  mp4: ['mp4', 'm4v', 'mov', '3gp', 'm4a'],
  matroska: ['webm', 'mkv'],
  avi: ['avi'],
  wav: ['wav'],
  mp3: ['mp3'],
  aac: ['aac'],
  ogg: ['ogg', 'opus'],
  flac: ['flac'],
  pdf: ['pdf'],
  zip: ['zip', 'docx', 'xlsx', 'pptx'],
  ole: ['doc', 'xls', 'ppt'],
  text: ['txt', 'csv'],
} as const;

export type FileFamily = keyof typeof FAMILY_EXTENSIONS;

const ascii = (head: Buffer, from: number, to: number): string => head.subarray(from, to).toString('latin1');
const startsWith = (head: Buffer, ...bytes: number[]): boolean => bytes.every((byte, i) => head[i] === byte);

/** Windows, Linux and macOS programs, and scripts with a shebang. */
function isProgram(head: Buffer): boolean {
  if (ascii(head, 0, 2) === 'MZ' || ascii(head, 0, 2) === '#!') return true;
  if (startsWith(head, 0x7f, 0x45, 0x4c, 0x46)) return true;
  const word = head.length >= 4 ? head.readUInt32BE(0) : 0;
  // Mach-O (32/64 bit, both endiannesses) and fat binaries; CAFEBABE is also a Java class.
  return [0xfeedface, 0xfeedfacf, 0xcefaedfe, 0xcffaedfe, 0xcafebabe].includes(word);
}

/** Text a browser or a server would run. */
const ACTIVE_TEXT = /^\s*(?:<\?(?:php|xml)|<!doctype|<(?:html|head|body|script|svg|iframe)\b)/i;

/** The brand of an ISO base-media file (`ftyp`): pictures share the container with video. */
function isoFamily(head: Buffer): FileFamily {
  const brand = ascii(head, 8, 12);
  if (/^avi[fs]$/.test(brand)) return 'avif';
  if (/^(?:hei[cxms]|hev[cxms]|mif1|msf1)$/.test(brand)) return 'heif';
  return 'mp4';
}

function riffFamily(head: Buffer): FileFamily | null {
  const kind = ascii(head, 8, 12);
  if (kind === 'WEBP') return 'webp';
  if (kind === 'WAVE') return 'wav';
  return kind === 'AVI ' ? 'avi' : null;
}

/** Fixed leading bytes, in the order they are tried. */
const MAGIC: ReadonlyArray<readonly [FileFamily, readonly number[]]> = [
  ['jpeg', [0xff, 0xd8, 0xff]],
  ['png', [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]],
  ['gif', [0x47, 0x49, 0x46, 0x38]],
  ['pdf', [0x25, 0x50, 0x44, 0x46, 0x2d]],
  ['zip', [0x50, 0x4b, 0x03, 0x04]],
  ['zip', [0x50, 0x4b, 0x05, 0x06]],
  ['ole', [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]],
  ['matroska', [0x1a, 0x45, 0xdf, 0xa3]],
  ['ogg', [0x4f, 0x67, 0x67, 0x53]],
  ['flac', [0x66, 0x4c, 0x61, 0x43]],
  ['mp3', [0x49, 0x44, 0x33]],
  ['bmp', [0x42, 0x4d]],
];

/** MPEG audio frames: the sync word, then the layer bits tell ADTS AAC from MP3. */
function mpegAudio(head: Buffer): FileFamily | null {
  if (head[0] !== 0xff || (head[1] & 0xe0) !== 0xe0) return null;
  return (head[1] & 0x06) === 0 ? 'aac' : 'mp3';
}

function isPlainText(head: Buffer): boolean {
  if (head.includes(0)) return false;
  // A multi-byte character cut at the end of the window is not an error.
  return !new TextDecoder('utf-8').decode(head.subarray(0, Math.max(0, head.length - 4))).includes('�');
}

/** The leading bytes of a file on disk. */
export async function headOfFile(filePath: string): Promise<Buffer> {
  const handle = await fsp.open(filePath, 'r');
  try {
    const { buffer, bytesRead } = await handle.read(Buffer.alloc(SIGNATURE_BYTES), 0, SIGNATURE_BYTES, 0);
    return buffer.subarray(0, bytesRead);
  } finally {
    await handle.close();
  }
}

/** Whether a file on disk is something an operating system would run. */
export const isProgramFile = async (filePath: string): Promise<boolean> => isProgram(await headOfFile(filePath));

/** The family the leading bytes name; null when they name none we accept. */
export function detectFamily(head: Buffer): FileFamily | null {
  if (isProgram(head)) return null;
  if (ascii(head, 4, 8) === 'ftyp') return isoFamily(head);
  if (ascii(head, 0, 4) === 'RIFF') return riffFamily(head);
  const magic = MAGIC.find(([, bytes]) => startsWith(head, ...bytes));
  if (magic) return magic[0];
  const audio = mpegAudio(head);
  if (audio) return audio;
  if (!head.length || ACTIVE_TEXT.test(head.toString('utf8'))) return null;
  return isPlainText(head) ? 'text' : null;
}

const refuse = (message: string) =>
  new GraphQLError(`file: ${message}`, { extensions: { code: 'BAD_USER_INPUT', field: 'file' } });

export interface VerifiedFile {
  /** The name with the extension its content calls for. */
  fileName: string;
  mimeType: string;
}

/** `image/jpg` and friends, spelled the way the rest of the code spells them. */
const normalMime = (mime: string | null | undefined): string => {
  const bare = (mime ?? '').split(';')[0].trim().toLowerCase();
  return bare === 'image/jpg' ? 'image/jpeg' : bare;
};

/**
 * Check a file's name and declared type against its bytes. A name without an
 * extension is given the one its content calls for; a declared type that is
 * generic (octet-stream) or of the same family is fine. Anything else is
 * refused with the reason.
 */
export function verifyFile(head: Buffer, fileName: string, declaredMime?: string | null): VerifiedFile {
  const family = detectFamily(head);
  if (!family) {
    throw refuse('This type of file is not accepted. Send an image, video, audio file, PDF, Office document, text, CSV or ZIP file.');
  }
  const allowed: readonly string[] = FAMILY_EXTENSIONS[family];
  const declared = normalMime(declaredMime);
  const generic = !declared || declared === 'application/octet-stream' || declared === 'binary/octet-stream';
  const declaredExt = generic ? '' : extensionForMime(declared);
  if (declaredExt && !allowed.includes(declaredExt)) {
    throw refuse(`The content is ${allowed[0].toUpperCase()}, not ${declared}. Send the matching mime_type, or leave it out.`);
  }
  const ext = extensionOf(fileName);
  if (ext && !allowed.includes(ext)) {
    throw refuse(`The content is ${allowed[0].toUpperCase()}, but the name ends in .${ext}. Rename the file to match its content.`);
  }
  const named = ext ? fileName : `${fileName}.${declaredExt || allowed[0]}`;
  return { fileName: named, mimeType: mimeFromFileName(named) };
}

/** Formats Instagram and Facebook publishing accept directly, or that the server converts for them. */
const SOCIAL_MIME = new Set(['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/quicktime']);

/** Whether a public file of this type can be handed to the social publishing APIs. */
export const isSocialMime = (mimeType: string): boolean => SOCIAL_MIME.has(mimeType);
