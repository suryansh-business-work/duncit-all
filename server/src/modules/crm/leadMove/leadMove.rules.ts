import { HOST_LEAD_STATUSES, VENUE_LEAD_STATUSES, type CrmLeadEntityType } from '@modules/crm/crm/crm.constants';
import { LEAD_LABELS, LEAD_NAME_FIELDS } from '@modules/crm/crm/leadModels';

/**
 * How one CRM lead becomes a lead of another type — pure, no database.
 *
 * Every field the target type also has is copied as it is; a handful the two
 * types name differently (a venue's logo is a host's profile photo) follow
 * their equivalent; everything the target type has no place for is written
 * into the moved lead's notes, so nothing a person typed is lost.
 */

/** At most this many leads move in one call — one page of the picker. */
export const MOVE_LIMITS = { leads: 100, reason: 300, idLength: 64 } as const;

/** The free-text notes field of each type: venue leads call theirs remarks. */
export const NOTES_FIELDS: Record<CrmLeadEntityType, string> = {
  VENUE_LEAD: 'remarks',
  HOST_LEAD: 'notes',
  ECOMM_LEAD: 'notes',
  CREATOR_LEAD: 'notes',
  COMMUNITY_LEAD: 'notes',
};

const STATUSES: Record<CrmLeadEntityType, readonly string[]> = {
  VENUE_LEAD: VENUE_LEAD_STATUSES,
  HOST_LEAD: HOST_LEAD_STATUSES,
  ECOMM_LEAD: HOST_LEAD_STATUSES,
  CREATOR_LEAD: HOST_LEAD_STATUSES,
  COMMUNITY_LEAD: HOST_LEAD_STATUSES,
};

/** Fields two types keep under different names; read both ways. */
const EQUIVALENTS: ReadonlyArray<readonly [string, string]> = [
  ['logo_url', 'profile_photo_url'],
  ['organization_name', 'brand_name'],
  ['community_size', 'member_count'],
];

/**
 * Not copied field by field: the id and the record stamps are set on their own
 * below, the score is worked out again under the new type's model, and the
 * write stamps who made the change.
 */
const SYSTEM_KEYS = new Set(['_id', '__v', 'id', 'quality', 'created_at', 'created_by', 'updated_at', 'updated_by']);

/** Labels for the fields whose raw value would mean nothing in a note. */
const LABELS: Record<string, string> = {
  category_ids: 'Categories',
  sub_category_ids: 'Sub-categories',
  linked_host_ids: 'Linked host leads',
};

/** Fields whose values are ids, shown in a note by the names they point at. */
const ID_FIELDS = new Set(Object.keys(LABELS));

export interface MoveNoteContext {
  movedAt: Date;
  actorName: string;
  reason: string;
  /** id → name for the categories and host leads a note would otherwise show as raw ids. */
  names: Readonly<Record<string, string>>;
  /** Venue leads that linked this host lead; the links go when it stops being a host lead. */
  linkedVenueNames: readonly string[];
  /** Records the target type cannot show (website pages, survey answers), kept for a move back. */
  leftBehind: readonly string[];
}

export interface MoveContext extends MoveNoteContext {
  from: CrmLeadEntityType;
  to: CrmLeadEntityType;
  /** Whether the target type's schema has this field. */
  hasPath: (path: string) => boolean;
  /** Both types' stage names in funnel order (CRM › Leads › Settings › Lead Stages); the built-in lists when left out. */
  stages?: StageLists;
}

export interface StageLists {
  from: readonly string[];
  to: readonly string[];
}

export interface MovedLead {
  /** The document to insert into the target type, under the same _id. */
  doc: Record<string, unknown>;
  /** Labels of the fields written into the notes because the target type has no place for them. */
  carried: string[];
}

const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

/** Nothing worth keeping: an unset, blank, empty, false or empty-object value. */
export function isBlank(value: unknown): boolean {
  if (value === null || value === undefined || value === false) return true;
  if (typeof value === 'string') return value.trim() === '';
  if (Array.isArray(value)) return value.length === 0;
  if (value instanceof Date) return Number.isNaN(value.getTime());
  if (typeof value === 'object') return isPlainObject(value) && Object.keys(value).length === 0;
  return false;
}

function isPlainObject(value: object): boolean {
  const proto = Object.getPrototypeOf(value) as unknown;
  return proto === Object.prototype || proto === null;
}

/** "capacity_min" → "Capacity min". */
export function labelOf(key: string): string {
  const label = LABELS[key];
  if (label) return label;
  const words = key.replaceAll('_', ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** A value as one line of a note. */
export function displayOf(key: string, value: unknown, names: Readonly<Record<string, string>>): string {
  if (Array.isArray(value)) {
    return value.map((item) => (ID_FIELDS.has(key) ? (names[String(item)] ?? String(item)) : displayOf(key, item, names))).join(', ');
  }
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (value === true) return 'Yes';
  if (value !== null && typeof value === 'object' && !isPlainObject(value)) return String(value);
  if (value !== null && typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

/** The target's name for a field the target does not have under the same name, if any. */
function equivalentOf(key: string, hasPath: (path: string) => boolean): string | null {
  for (const [a, b] of EQUIVALENTS) {
    if (key === a && hasPath(b)) return b;
    if (key === b && hasPath(a)) return a;
  }
  return null;
}

/**
 * The status the lead keeps: its own when the target type has it, else the
 * nearest earlier stage of its own pipeline that the target type has (a venue
 * lead has no "Qualified", so a qualified host lead becomes "Contacted"), else
 * the target's first stage.
 */
export function statusFor(to: CrmLeadEntityType, status: unknown, stages?: StageLists): string {
  const allowed = stages?.to ?? STATUSES[to];
  const order = stages?.from ?? HOST_LEAD_STATUSES;
  const current = text(status);
  if (allowed.includes(current)) return current;
  const nearestFirst = order.slice(0, Math.max(order.indexOf(current), 0)).reverse();
  return nearestFirst.find((stage) => allowed.includes(stage)) ?? allowed[0];
}

/** Why a lead cannot become a lead of the target type, or null when it can. */
export function moveProblem(to: CrmLeadEntityType, source: Record<string, unknown>): string | null {
  if (to === 'VENUE_LEAD' && !text(source.city)) {
    return 'A venue lead needs a city. Add the city to this lead, then move it.';
  }
  return null;
}

/** The block appended to the moved lead's notes: when, by whom, why, and what had no place. */
export function moveNote(
  from: CrmLeadEntityType,
  to: CrmLeadEntityType,
  carriedLines: readonly string[],
  context: MoveNoteContext & { statusWas: string | null }
): string {
  const by = context.actorName ? ` by ${context.actorName}` : '';
  const lines = [`Moved from ${LEAD_LABELS[from]} to ${LEAD_LABELS[to]} on ${context.movedAt.toISOString().slice(0, 10)}${by}.`];
  if (context.reason) lines.push(`Reason: ${context.reason}`);
  if (context.statusWas) lines.push(`Status was ${context.statusWas}.`);
  if (context.linkedVenueNames.length > 0) lines.push(`Was linked to venue leads: ${context.linkedVenueNames.join(', ')}.`);
  if (carriedLines.length > 0) lines.push(`${LEAD_LABELS[from]} fields kept here:`, ...carriedLines.map((line) => `- ${line}`));
  if (context.leftBehind.length > 0) {
    lines.push(`Not shown on a ${LEAD_LABELS[to].toLowerCase()}: ${context.leftBehind.join(', ')}. They come back if it is moved back.`);
  }
  return lines.join('\n');
}

/** The lead as a document of the target type, and the fields that went into its notes. */
export function buildMovedLead(source: Record<string, unknown>, context: MoveContext): MovedLead {
  const { from, to, hasPath } = context;
  const nameFrom = LEAD_NAME_FIELDS[from];
  const notesFrom = NOTES_FIELDS[from];
  const doc: Record<string, unknown> = { _id: source._id, [LEAD_NAME_FIELDS[to]]: source[nameFrom] };
  const carried: string[] = [];
  const carriedLines: string[] = [];

  for (const [key, value] of Object.entries(source)) {
    if (SYSTEM_KEYS.has(key) || key === nameFrom || key === notesFrom || key === 'lead_status' || isBlank(value)) continue;
    const targetKey = hasPath(key) ? key : equivalentOf(key, hasPath);
    if (targetKey) {
      doc[targetKey] = value;
      continue;
    }
    carried.push(labelOf(key));
    carriedLines.push(`${labelOf(key)}: ${displayOf(key, value, context.names)}`);
  }

  doc.lead_status = statusFor(to, source.lead_status, context.stages);
  // The lead keeps when and by whom it was first made; the move is stamped as its latest change.
  doc.created_at = source.created_at ?? context.movedAt;
  doc.created_by = source.created_by ?? null;
  doc.updated_at = context.movedAt;
  if (to === 'VENUE_LEAD' && !text(doc.full_address)) doc.full_address = [text(source.area), text(source.city)].filter(Boolean).join(', ');

  const note = moveNote(from, to, carriedLines, { ...context, statusWas: changedStatus(source.lead_status, doc.lead_status) });
  doc[NOTES_FIELDS[to]] = [text(source[notesFrom]), note].filter(Boolean).join('\n\n');
  return { doc, carried };
}

/** The lead's old status when the move had to change it; null when it kept it. */
function changedStatus(before: unknown, after: unknown): string | null {
  const was = text(before);
  return was && was !== after ? was : null;
}
