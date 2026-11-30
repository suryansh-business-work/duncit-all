import {
  GUARD_MODES,
  MAX_ARG_DEPTH,
  MAX_ARGS_BYTES,
  MAX_STRING_LENGTH,
  META_CONFIRM,
  META_GUARD,
  META_PARAMS,
  META_REASON,
  REASON_MAX_LENGTH,
  REASON_MIN_LENGTH,
  type GuardMode,
} from '../mcp.constants';
import { base64CapOf, base64FileMb, isBase64File, isForwarded, type ArgLimits } from '../catalog/limits';
import type { McpTool } from '../tools/tool.types';
import { checkArguments, missingFields, type ArgumentProblem } from './schema-check';

/**
 * The checks every call passes before anything reaches GraphQL: the shape,
 * the size, no parameter the tool does not declare, the meta parameters, the
 * required arguments, and then every value against the tool's schema all the
 * way down (execute/schema-check). GraphQL then coerces every value against
 * its real type — so the AI gets a precise sentence back instead of a failed
 * or half-filled write.
 */

export type InputErrorCode = 'INVALID_ARGUMENTS' | 'CONFIRMATION_REQUIRED' | 'VALIDATION_FAILED';

/**
 * What the model is told when values are missing or wrong: every problem, the
 * fields to ask the person for, and that nothing was saved. Values are never
 * echoed back — they may be personal data.
 */
export function validationMessage(problems: readonly ArgumentProblem[]): string {
  const lines = problems.map((problem) => `- ${problem.message}`);
  const missing = missingFields(problems);
  const ask = missing.length
    ? `Ask the user for: ${missing.join(', ')}.`
    : 'Ask the user for the correct values if you are not certain of them.';
  return [
    `Nothing was saved. ${problems.length === 1 ? 'One value needs' : `${problems.length} values need`} fixing:`,
    ...lines,
    `${ask} Never guess, invent or fill in placeholder values; call again once you have them.`,
  ].join('\n');
}

export class ToolInputError extends Error {
  constructor(
    readonly code: InputErrorCode,
    message: string
  ) {
    super(message);
  }
}

export interface ParsedCall {
  /** The tool's own arguments — meta parameters removed. */
  toolArgs: Record<string, unknown>;
  reason: string | null;
  guard: GuardMode | null;
}

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** The deepest nesting and the longest string anywhere in a value. */
function measure(value: unknown, depth = 0): { depth: number; longest: number } {
  if (typeof value === 'string') return { depth, longest: value.length };
  if (value === null || typeof value !== 'object') return { depth, longest: 0 };
  let result = { depth, longest: 0 };
  for (const item of Object.values(value)) {
    const inner = measure(item, depth + 1);
    result = { depth: Math.max(result.depth, inner.depth), longest: Math.max(result.longest, inner.longest) };
  }
  return result;
}

/** 262144 → "256 KB", 15728640 → "15 MB". */
function sizeLabel(bytes: number): string {
  const mb = bytes / (1024 * 1024);
  return Number.isInteger(mb) ? `${mb} MB` : `${bytes / 1024} KB`;
}

/** A whole file sent as base64: its own length cap, and nothing but base64. */
function checkBase64File(key: string, value: string, max: number): void {
  if (value.length > max) {
    throw new ToolInputError(
      'INVALID_ARGUMENTS',
      `${key} is longer than ${max} characters (a file of about ${base64FileMb(max)} MB). Send a bigger file in parts (uploads_start_chunked_upload) or with an upload link (uploads_create_upload_link) instead.`
    );
  }
  if (!isBase64File(value)) {
    throw new ToolInputError(
      'INVALID_ARGUMENTS',
      `${key} must be the file as base64: only A–Z, a–z, 0–9, + and /, with = padding at the end, optionally after a data:<mime>;base64, prefix.`
    );
  }
}

/**
 * The size, depth and string-length limits. Each top-level argument is measured
 * on its own, so a tool's base64 file argument can have its own cap while every
 * other string — nested ones included — keeps MAX_STRING_LENGTH; an argument
 * handed on to another tool is left to that tool's own call.
 */
function checkSize(args: Record<string, unknown>, limits: ArgLimits | undefined): void {
  const maxBytes = limits?.bytes ?? MAX_ARGS_BYTES;
  if (Buffer.byteLength(JSON.stringify(args)) > maxBytes) {
    throw new ToolInputError('INVALID_ARGUMENTS', `Arguments are larger than ${sizeLabel(maxBytes)}.`);
  }
  let deepest = 0;
  let longest = 0;
  for (const [key, value] of Object.entries(args)) {
    if (isForwarded(limits, key)) continue;
    const fileCap = base64CapOf(limits, key);
    if (fileCap !== undefined && typeof value === 'string') {
      checkBase64File(key, value, fileCap);
      continue;
    }
    const inner = measure(value, 1);
    deepest = Math.max(deepest, inner.depth);
    longest = Math.max(longest, inner.longest);
  }
  if (deepest > MAX_ARG_DEPTH) throw new ToolInputError('INVALID_ARGUMENTS', `Arguments are nested deeper than ${MAX_ARG_DEPTH} levels.`);
  if (longest > MAX_STRING_LENGTH) {
    throw new ToolInputError('INVALID_ARGUMENTS', `A text value is longer than ${MAX_STRING_LENGTH} characters.`);
  }
}

function readReason(raw: Record<string, unknown>, writes: boolean): string | null {
  const value = raw[META_REASON];
  if (value === undefined || value === null) {
    if (writes) {
      throw new ToolInputError('INVALID_ARGUMENTS', `${META_REASON} is required for tools that change data: say in one sentence why you are making this change.`);
    }
    return null;
  }
  const reason = typeof value === 'string' ? value.trim() : '';
  if (reason.length < REASON_MIN_LENGTH || reason.length > REASON_MAX_LENGTH) {
    throw new ToolInputError('INVALID_ARGUMENTS', `${META_REASON} must be ${REASON_MIN_LENGTH}–${REASON_MAX_LENGTH} characters of text.`);
  }
  return reason;
}

/**
 * The reason as the AI gave it, for the activity log only — trimmed and cut to
 * length, never validated — so a call refused for its arguments still says why.
 */
export function peekReason(raw: unknown): string | null {
  if (!isPlainObject(raw)) return null;
  const value = raw[META_REASON];
  if (typeof value !== 'string') return null;
  const reason = value.trim();
  return reason ? reason.slice(0, REASON_MAX_LENGTH) : null;
}

function readGuard(raw: Record<string, unknown>): GuardMode | null {
  const value = raw[META_GUARD];
  if (value === undefined || value === null) return null;
  if (!(GUARD_MODES as readonly unknown[]).includes(value)) {
    throw new ToolInputError('INVALID_ARGUMENTS', `${META_GUARD} must be one of: ${GUARD_MODES.join(', ')}.`);
  }
  return value as GuardMode;
}

export function parseCallArgs(tool: McpTool, raw: unknown): ParsedCall {
  const args = raw ?? {};
  if (!isPlainObject(args)) throw new ToolInputError('INVALID_ARGUMENTS', 'Arguments must be a JSON object.');
  checkSize(args, tool.limits);

  const declared = Object.keys(tool.inputSchema.properties ?? {});
  const unknown = Object.keys(args).filter((key) => !declared.includes(key));
  if (unknown.length) {
    throw new ToolInputError(
      'INVALID_ARGUMENTS',
      `Unknown parameter${unknown.length > 1 ? 's' : ''}: ${unknown.join(', ')}. ${tool.name} accepts: ${declared.join(', ')}.`
    );
  }

  const reason = readReason(args, tool.risk !== 'READ');
  const guard = readGuard(args);
  if (tool.confirm && args[META_CONFIRM] !== true) {
    throw new ToolInputError(
      'CONFIRMATION_REQUIRED',
      `${tool.title} needs the user's explicit OK. Describe exactly what will change, ask them, and call again with ${META_CONFIRM}: true only if they agree.`
    );
  }

  const missing = (tool.inputSchema.required ?? []).filter(
    (key) => !(META_PARAMS as readonly string[]).includes(key) && (args[key] === undefined || args[key] === null)
  );
  if (missing.length) throw new ToolInputError('INVALID_ARGUMENTS', `Missing required parameter${missing.length > 1 ? 's' : ''}: ${missing.join(', ')}.`);

  const toolArgs = Object.fromEntries(
    Object.entries(args).filter(([key]) => !(META_PARAMS as readonly string[]).includes(key))
  );
  // Curated tools parse their own arguments with zod in run(); a GraphQL tool's
  // schema is the resolver's contract, checked here in full.
  if (tool.source === 'graphql') {
    const problems = checkArguments(tool.inputSchema, toolArgs, tool.risk !== 'READ');
    if (problems.length) throw new ToolInputError('VALIDATION_FAILED', validationMessage(problems));
  }
  return { toolArgs, reason, guard };
}
