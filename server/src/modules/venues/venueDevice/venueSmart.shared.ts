import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import { z } from 'zod';
import { entityAuditService } from '@modules/platform/entityAudit/entityAudit.service';
import { VenueModel } from '@modules/venues/venue/venue.model';

/**
 * What the three Venue Smart modules (devices, tables, cameras) share: input
 * parsing with field-level errors, and the venue change log they write to.
 */

/**
 * A signing key for one Venue Smart purpose, DERIVED from the session secret
 * (never the secret itself), so a token or hash made for one purpose is never
 * accepted for another. Same dev fallback as the member session (context.ts).
 */
export const derivedKey = (purpose: string): string => `${process.env.JWT_SECRET || 'dev-secret'}:${purpose}`;

const DUPLICATE_KEY = 11000;

export const isDuplicateKey = (error: unknown): boolean =>
  typeof error === 'object' && error !== null && (error as { code?: unknown }).code === DUPLICATE_KEY;

/**
 * Parse or refuse. The first problem is the message (the apps show it as is);
 * `fields` maps each field path to its first problem so a form can mark it.
 */
export function parseInput<S extends z.ZodType>(schema: S, raw: unknown): z.output<S> {
  const result = schema.safeParse(raw);
  if (result.success) return result.data;
  const fields: Record<string, string> = {};
  for (const issue of result.error.issues) {
    const path = issue.path.map(String).join('.') || 'input';
    fields[path] ??= issue.message;
  }
  const errors = result.error.issues.map((issue) => issue.message);
  throw new GraphQLError(errors[0], { extensions: { code: 'BAD_USER_INPUT', errors, fields } });
}

/** Refuse one field with its own message, the same shape parseInput answers. */
export function badInputField(field: string, message: string): never {
  throw new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT', errors: [message], fields: { [field]: message } } });
}

/** An id argument: a valid ObjectId string, trimmed. */
export const idField = (message: string) =>
  z.string({ error: message }).trim().refine((value) => Types.ObjectId.isValid(value), { message });

/** An ISO 8601 instant. */
export const instantField = (message: string) =>
  z
    .string({ error: message })
    .trim()
    .refine((value) => value.length > 0 && !Number.isNaN(Date.parse(value)), { message })
    .transform((value) => new Date(value));

/** The device session argument: absent, null or blank all mean "the signed-in owner". */
export const sessionArg = (value: unknown): string | null => (typeof value === 'string' && value.trim() ? value.trim() : null);

export const iso = (date: Date | null | undefined): string | null => (date ? date.toISOString() : null);

/** The venue change log lines Venue Smart writes, as entityAudit.fields.ts labels them. */
export type SmartAuditField = 'device' | 'table_status' | 'live_view';

/**
 * One line in the venue's change log (Venues console › History). The values are
 * plain descriptions — a device as "<name> · <role>", a table as "<label>:
 * <status>" — never a code or a session.
 */
export async function recordSmartAudit(venueId: Types.ObjectId, field: SmartAuditField, before: string, after: string) {
  const venue = await VenueModel.findById(venueId).select('venue_name owner_user_id').lean();
  const record = (value: string) => ({
    venue_name: venue?.venue_name ?? '',
    owner_user_id: venue?.owner_user_id ?? null,
    venue_smart: { [field]: value },
  });
  await entityAuditService.record({ entityType: 'VENUE', entityId: venueId.toHexString(), before: record(before), after: record(after) });
}
