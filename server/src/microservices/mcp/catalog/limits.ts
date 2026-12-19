import { MAX_BASE64_FILE_CHARS, MAX_FILE_ARGS_BYTES, MAX_GATEWAY_ARGS_BYTES } from '../mcp.constants';
import type { ToolInputSchema } from './json-schema';

/**
 * The few arguments allowed past the input limits every other call is held to
 * (MAX_STRING_LENGTH per string, MAX_ARGS_BYTES per call):
 *
 *  - A whole file sent as base64 (`uploadImageToImagekit.fileBase64`): up to
 *    MAX_BASE64_FILE_CHARS, and nothing but the base64 alphabet, optionally
 *    after a `data:<mime>;base64,` prefix. It is decoded into a file, never
 *    saved or shown as text, so no model ever reads it as words — the
 *    injection guard skips it rather than run every rule over megabytes of it.
 *  - mcp_call_tool's `arguments`: measured by the tool they are handed to,
 *    which runs the whole pipeline again under its own limits.
 *
 * Every other string in the same call, and every string nested inside an
 * input object, keeps the 20,000-character cap.
 */

export interface ArgLimits {
  /** The whole arguments object, in bytes of its JSON. */
  bytes: number;
  /** Top-level arguments that carry a file as base64, each with its own length cap. */
  base64?: Readonly<Record<string, number>>;
  /** Top-level arguments handed on to another tool, which checks them itself. */
  forwarded?: readonly string[];
}

/** GraphQL tools, keyed by their field name. */
export const ARG_LIMITS: ReadonlyMap<string, ArgLimits> = new Map<string, ArgLimits>([
  ['uploadImageToImagekit', { bytes: MAX_FILE_ARGS_BYTES, base64: { fileBase64: MAX_BASE64_FILE_CHARS } }],
  ['uploadFileChunk', { bytes: MAX_FILE_ARGS_BYTES, base64: { chunk_base64: MAX_BASE64_FILE_CHARS } }],
  ['readStrategicNearbyPdf', { bytes: MAX_FILE_ARGS_BYTES, base64: { base64: MAX_BASE64_FILE_CHARS } }],
]);

/** The curated uploads_upload_file. */
export const UPLOAD_FILE_LIMITS: ArgLimits = { bytes: MAX_FILE_ARGS_BYTES, base64: { file_base64: MAX_BASE64_FILE_CHARS } };

/** The gateway's mcp_call_tool. */
export const CALL_TOOL_LIMITS: ArgLimits = { bytes: MAX_GATEWAY_ARGS_BYTES, forwarded: ['arguments'] };

/** Roughly how big a file this many base64 characters decode to, in whole MB. */
export const base64FileMb = (chars: number): number => Math.floor((chars * 3) / 4 / 1_000_000);

/** The length cap of a top-level base64 argument, or undefined when the argument has none. */
export function base64CapOf(limits: ArgLimits | undefined, key: string): number | undefined {
  const caps = limits?.base64;
  return caps && Object.hasOwn(caps, key) ? caps[key] : undefined;
}

/** Whether a top-level argument is handed on to another tool. */
export const isForwarded = (limits: ArgLimits | undefined, key: string): boolean => Boolean(limits?.forwarded?.includes(key));

const DATA_URL_PREFIX = /^data:[\w.+-]+\/[\w.+-]+;base64,/;
const BASE64_BODY = /^[A-Za-z0-9+/]*={0,2}$/;

/** Only the base64 alphabet (with `=` padding at the end), optionally after a data URL prefix. */
export function isBase64File(value: string): boolean {
  const prefix = DATA_URL_PREFIX.exec(value);
  return BASE64_BODY.test(prefix ? value.slice(prefix[0].length) : value);
}

/** The tool's schema with each base64 argument's own cap, so the model is shown the real limit. */
export function withArgLimits(schema: ToolInputSchema, limits: ArgLimits | undefined): ToolInputSchema {
  if (!limits?.base64) return schema;
  const properties = { ...schema.properties };
  for (const [key, max] of Object.entries(limits.base64)) {
    const property = properties[key];
    if (!property) continue;
    properties[key] = {
      ...property,
      maxLength: max,
      description: `The file as base64 (A–Z, a–z, 0–9, + and /, = padding), optionally after data:<mime>;base64, — at most ${max} characters, a file of about ${base64FileMb(max)} MB. For a bigger file, use uploads_upload_file (file or file_url) or send it in parts (uploads_start_chunked_upload).`,
    };
  }
  return { ...schema, properties };
}

/**
 * The arguments the injection guard reads: everything except base64 files
 * (validate.ts has already checked they are nothing but base64, and they are
 * decoded into a file, never kept as text) and arguments handed to another
 * tool, whose own call scans them.
 */
export function scannableArgs(limits: ArgLimits | undefined, args: Record<string, unknown>): Record<string, unknown> {
  if (!limits) return args;
  const skip = (key: string, value: unknown): boolean =>
    isForwarded(limits, key) || (base64CapOf(limits, key) !== undefined && typeof value === 'string');
  return Object.fromEntries(Object.entries(args).filter(([key, value]) => !skip(key, value)));
}
