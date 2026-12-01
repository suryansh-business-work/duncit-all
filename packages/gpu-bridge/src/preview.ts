import { record, text } from './util.js';

/** ComfyUI's binary socket messages: a type, a header of that type's own, then the picture. */
const PREVIEW_IMAGE = 1;
const PREVIEW_IMAGE_WITH_METADATA = 4;
const JPEG_CODE = 1;

/** The most the server takes as one frame. */
export const MAX_PREVIEW_BYTES = 60_000;

interface Found {
  image: Buffer;
  /** '' when the message does not say whose frame it is. */
  promptId: string;
}

const isJpeg = (bytes: Buffer): boolean => bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8;

function withMetadata(message: Buffer): Found | null {
  const length = message.readUInt32BE(4);
  if (length > message.length - 8) return null;
  try {
    const metadata = record(JSON.parse(message.subarray(8, 8 + length).toString('utf8')) as unknown);
    return { image: message.subarray(8 + length), promptId: text(metadata.prompt_id) };
  } catch {
    return null;
  }
}

function imageOf(message: Buffer): Found | null {
  const type = message.readUInt32BE(0);
  if (type === PREVIEW_IMAGE) return message.readUInt32BE(4) === JPEG_CODE ? { image: message.subarray(8), promptId: '' } : null;
  return type === PREVIEW_IMAGE_WITH_METADATA ? withMetadata(message) : null;
}

/**
 * The JPEG in a preview message, or null for anything else: another kind of
 * message, a PNG, a frame larger than the server takes, or a frame of another run.
 */
export function previewFrame(message: Buffer, runId: string): Buffer | null {
  if (message.length < 12) return null;
  const found = imageOf(message);
  if (!found || (found.promptId !== '' && found.promptId !== runId)) return null;
  return isJpeg(found.image) && found.image.length <= MAX_PREVIEW_BYTES ? found.image : null;
}
