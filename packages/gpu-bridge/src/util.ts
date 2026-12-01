/** Small helpers every part of the bridge uses. Nothing here reads a file or the network. */

export type Json = Record<string, unknown>;

export const isRecord = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);
export const record = (value: unknown): Json => (isRecord(value) ? value : {});
export const text = (value: unknown): string => (typeof value === 'string' ? value : '');
export const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
export const count = (value: unknown): number => (typeof value === 'number' && Number.isFinite(value) ? value : 0);
export const toMb = (bytes: unknown): number => Math.round(count(bytes) / 1_048_576);

/** What went wrong, in one line. */
export function messageOf(error: unknown): string {
  if (!(error instanceof Error)) return String(error);
  const cause = error.cause instanceof Error ? `: ${error.cause.message}` : '';
  return `${error.message}${cause}`;
}

/** Where the bridge says what it is doing: standard error, so the MCP server's standard output stays clean. */
export type Log = (message: string) => void;

const UUID = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/;
/** ComfyUI takes a prompt id only in this form. */
export const isRunId = (value: unknown): value is string => typeof value === 'string' && UUID.test(value);

const LOOPBACK = new Set(['127.0.0.1', 'localhost', '[::1]']);
export const isLoopback = (url: URL): boolean => LOOPBACK.has(url.hostname);
