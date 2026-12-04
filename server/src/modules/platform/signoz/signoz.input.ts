import { z } from 'zod';
import { refuseInput } from '@modules/ai/aiLimits/aiLimits.settings';
import { SIGNOZ_LIMITS } from './signoz.limits';
import type { LogFilter, SignozEnvironment } from './signoz.sql';

/**
 * What the SigNoz MCP tools accept. Validated at the API, so the GraphQL query
 * and its MCP tool give the same refusals with the same field names.
 */

const HOUR_MS = 60 * 60 * 1000;

/** GraphQL enum value → the environment attribute every record carries. */
const ENVIRONMENTS: Record<'PRODUCTION' | 'STAGING' | 'LOCALHOST', SignozEnvironment> = {
  PRODUCTION: 'production',
  STAGING: 'staging',
  LOCALHOST: 'localhost',
};

const text = (max: number) => z.string().trim().max(max, `At most ${max} characters`).nullish();

const filterSchema = z.object({
  surface: text(SIGNOZ_LIMITS.surfaceChars),
  level: z.enum(['ERROR', 'WARN']).nullish(),
  environment: z.enum(['PRODUCTION', 'STAGING', 'LOCALHOST']).nullish(),
  search: text(SIGNOZ_LIMITS.textChars),
  page: text(SIGNOZ_LIMITS.nameChars),
  component: text(SIGNOZ_LIMITS.nameChars),
  user_id: text(SIGNOZ_LIMITS.surfaceChars),
  from: z.iso.datetime({ offset: true, message: 'from must be an ISO 8601 date-time' }).nullish(),
  to: z.iso.datetime({ offset: true, message: 'to must be an ISO 8601 date-time' }).nullish(),
});

const logsSchema = filterSchema.extend({
  limit: z.number().int().min(1).max(SIGNOZ_LIMITS.maxLimit).nullish(),
  offset: z.number().int().min(0).max(SIGNOZ_LIMITS.maxOffset).nullish(),
});

export type SignozFilterInput = z.input<typeof filterSchema>;
export type SignozLogsInput = z.input<typeof logsSchema>;

/** The range a question covers; no `from` means the last day before `to`. */
function rangeMs(from: string | null | undefined, to: string | null | undefined, now: number): { fromMs: number; toMs: number } {
  const toMs = to ? Date.parse(to) : now;
  return { fromMs: from ? Date.parse(from) : toMs - SIGNOZ_LIMITS.defaultHours * HOUR_MS, toMs };
}

/** The range checks a form would make, as field-level issues. */
function checkRange(input: { from?: string | null; to?: string | null }, ctx: z.RefinementCtx, now: number): void {
  const { fromMs, toMs } = rangeMs(input.from, input.to, now);
  const issue = (path: string, message: string) => ctx.addIssue({ code: 'custom', path: [path], message });
  if (toMs > now + SIGNOZ_LIMITS.futureSkewMs) issue('to', 'to is in the future');
  if (fromMs >= toMs) issue('from', 'from must be before to');
  if (toMs - fromMs > SIGNOZ_LIMITS.maxRangeDays * 24 * HOUR_MS) issue('from', `The range can span at most ${SIGNOZ_LIMITS.maxRangeDays} days`);
}

/** A blank text filter means "no filter", not "an empty value". */
const optional = (value: string | null | undefined): string | undefined => value || undefined;

function toFilter(input: z.output<typeof filterSchema>, now: number): LogFilter {
  return {
    ...rangeMs(input.from, input.to, now),
    surface: optional(input.surface),
    level: input.level ?? undefined,
    environment: input.environment ? ENVIRONMENTS[input.environment] : undefined,
    search: optional(input.search),
    page: optional(input.page),
    component: optional(input.component),
    userId: optional(input.user_id),
  };
}

export function parseFilter(raw: SignozFilterInput | null | undefined, now = Date.now()): LogFilter {
  const parsed = filterSchema.superRefine((input, ctx) => checkRange(input, ctx, now)).safeParse(raw ?? {});
  if (!parsed.success) refuseInput(parsed.error);
  return toFilter(parsed.data, now);
}

export function parseLogsInput(raw: SignozLogsInput | null | undefined, now = Date.now()): { filter: LogFilter; limit: number; offset: number } {
  const parsed = logsSchema.superRefine((input, ctx) => checkRange(input, ctx, now)).safeParse(raw ?? {});
  if (!parsed.success) refuseInput(parsed.error);
  return {
    filter: toFilter(parsed.data, now),
    limit: parsed.data.limit ?? SIGNOZ_LIMITS.defaultLimit,
    offset: parsed.data.offset ?? 0,
  };
}
