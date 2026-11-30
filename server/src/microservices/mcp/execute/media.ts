import { stripInvisible } from '../guard/injection';
import { CHARS_PER_TOKEN } from '../mcp.constants';
import type { ImageBlock, MediaBlock, TextBlock, ToolMedia } from '../tools/tool.types';

/**
 * Tool results that carry pictures.
 *
 * A curated tool returns a ToolMediaResult instead of plain data when it has
 * pictures for the AI client to look at. The pipeline keeps the two apart: the
 * data goes through the usual JSON envelope (stripped, scanned, size-capped),
 * the pictures become native MCP `image` content beside it — never base64 in
 * the text, which a vision model cannot see. The labels are text blocks the
 * tool writes from ids and dates only, and are stripped like the data.
 */

export class ToolMediaResult {
  constructor(
    readonly data: unknown,
    readonly media: ToolMedia
  ) {}
}

/** The most picture bytes one result may carry (before base64), so a batch cannot grow without bound. */
export const MAX_RESULT_IMAGE_BYTES = 16 * 1024 * 1024;

export const imageBlock = (bytes: Buffer, mimeType: string): ImageBlock => ({ type: 'image', data: bytes.toString('base64'), mimeType });

export const textBlock = (text: string): TextBlock => ({ type: 'text', text });

/** Roughly what a picture costs a vision model, by Claude's published estimate (width × height ÷ 750). */
export const imageTokens = (width: number, height: number): number => Math.ceil((Math.max(0, width) * Math.max(0, height)) / 750);

/** A tool's return value split into its data and its pictures (none for an ordinary result). */
export function splitMedia(value: unknown): { data: unknown; media?: ToolMedia } {
  if (!(value instanceof ToolMediaResult)) return { data: value };
  const blocks = value.media.blocks.map((block): MediaBlock => (block.type === 'text' ? textBlock(String(stripInvisible(block.text).value)) : block));
  return { data: value.data, media: blocks.length ? { blocks, imageTokens: value.media.imageTokens } : undefined };
}

/** What the pictures and labels add to the context, in characters — for the usage estimate (images by their token cost). */
export function mediaChars(media: ToolMedia | undefined): number {
  if (!media) return 0;
  const labels = media.blocks.reduce((sum, block) => sum + (block.type === 'text' ? block.text.length : 0), 0);
  return labels + media.imageTokens * CHARS_PER_TOKEN;
}

/**
 * Keeps one result's pictures within MAX_RESULT_IMAGE_BYTES and counts their
 * token cost. `take` says whether another picture of this size still fits.
 */
export class ImageBudget {
  private bytes = 0;
  tokens = 0;

  constructor(private readonly limit = MAX_RESULT_IMAGE_BYTES) {}

  take(size: number, width: number, height: number): boolean {
    if (this.bytes + size > this.limit) return false;
    this.bytes += size;
    this.tokens += imageTokens(width, height);
    return true;
  }
}
