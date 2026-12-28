import { GraphQLError } from 'graphql';
import type { Types } from 'mongoose';
import { TABLE_LABEL_MAX, TABLE_LABEL_PATTERN, TABLE_SEATS_MAX } from '@modules/venues/venueTable/venueTable.constants';
import {
  VENUE_CAPACITY_ITEM_LIMIT,
  VENUE_CAPACITY_LABEL_MAX,
  VENUE_CAPACITY_MAX,
  VENUE_SPACE_KINDS,
  VENUE_SPACE_KIND_OTHER_MAX,
  type VenueSpaceKind,
} from './venue.constants';
import { webUrl } from './venue.media';

/**
 * The spaces a venue offers ("Your spaces"): what each one is for, its name,
 * how many people it holds, a photo, and — for a table only — whether the
 * camera keeps its status.
 */

/** One stored space. A key a space does not carry is left out, never stored as a blank. */
export interface IVenueCapacityItem {
  label: string;
  capacity: number;
  kind?: VenueSpaceKind;
  /** What an OTHER space is, in the venue's own words. */
  kind_other?: string;
  photo_url?: string;
  /** TABLE only: the camera may move this table between free and busy. */
  ai_enabled?: boolean;
  /** TABLE only: the floor-plan table this space is. */
  table_id?: Types.ObjectId;
}

/** A space as an app sends it. Apps from before spaces had a kind send only `label` and `capacity`. */
interface CapacityItemInput {
  label?: unknown;
  capacity?: unknown;
  kind?: unknown;
  kind_other?: unknown;
  photo_url?: unknown;
  ai_enabled?: unknown;
  table_id?: unknown;
}

const bad = (message: string): never => {
  throw new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT' } });
};

const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');
const keyOf = (label: string) => label.toLowerCase();

/** The stored space a sent one is: its floor-plan table when it names one, otherwise the space of that name. */
function storedSpace(item: CapacityItemInput, stored: readonly IVenueCapacityItem[]) {
  const tableId = text(item.table_id);
  const byTable = tableId ? stored.find((row) => row.table_id && String(row.table_id) === tableId) : undefined;
  return byTable ?? stored.find((row) => keyOf(row.label) === keyOf(text(item.label)));
}

function spaceKind(raw: unknown): VenueSpaceKind | undefined {
  if (raw === null || raw === undefined) return undefined;
  const kind = VENUE_SPACE_KINDS.find((option) => option === raw);
  return kind ?? bad('Choose what this capacity is for');
}

function otherKind(raw: unknown): string {
  const other = text(raw);
  if (!other) return bad('Say what this space is');
  if (other.length > VENUE_SPACE_KIND_OTHER_MAX) return bad(`Use at most ${VENUE_SPACE_KIND_OTHER_MAX} characters to say what the space is`);
  return other;
}

function photo(raw: unknown, label: string): { photo_url?: string } {
  const url = text(raw);
  if (!url) return {};
  if (!webUrl(url)) return bad(`Add the photo of "${label}" again`);
  return { photo_url: url };
}

/** A table is also a table on the floor plan, so it follows the floor plan's rules. */
function checkTable(label: string, capacity: number) {
  if (label.length > TABLE_LABEL_MAX) bad(`Use at most ${TABLE_LABEL_MAX} characters for the table name "${label}"`);
  if (!TABLE_LABEL_PATTERN.test(label)) bad(`Use letters, numbers, spaces, - or _ for the table name "${label}"`);
  if (capacity > TABLE_SEATS_MAX) bad(`A table holds at most ${TABLE_SEATS_MAX} people`);
}

function kindFields(item: CapacityItemInput, was: IVenueCapacityItem | undefined, label: string, capacity: number): Partial<IVenueCapacityItem> {
  // Left out (an older app) keeps what is stored.
  const kind = item.kind === undefined ? was?.kind : spaceKind(item.kind);
  if (item.ai_enabled === true && kind !== 'TABLE') bad('AI table status is only for a table');
  if (!kind) return {};
  if (kind === 'OTHER') return { kind, kind_other: otherKind(item.kind_other === undefined ? was?.kind_other : item.kind_other) };
  if (kind !== 'TABLE') return { kind };
  checkTable(label, capacity);
  return {
    kind,
    ai_enabled: typeof item.ai_enabled === 'boolean' ? item.ai_enabled : (was?.ai_enabled ?? true),
    // Only ever the stored link: an id an app makes up is never followed.
    ...(was?.table_id ? { table_id: was.table_id } : {}),
  };
}

function normalizeItem(item: CapacityItemInput, stored: readonly IVenueCapacityItem[]): IVenueCapacityItem {
  const label = text(item.label);
  const capacity = Math.trunc(Number(item.capacity));
  if (!label) bad('Every capacity entry needs a label');
  if (label.length > VENUE_CAPACITY_LABEL_MAX) bad(`Capacity labels must be ${VENUE_CAPACITY_LABEL_MAX} characters or fewer`);
  if (!Number.isFinite(capacity) || capacity < 1 || capacity > VENUE_CAPACITY_MAX) {
    bad(`Enter a capacity between 1 and ${VENUE_CAPACITY_MAX} for "${label}"`);
  }
  const was = storedSpace(item, stored);
  return {
    label,
    capacity,
    ...kindFields(item, was, label, capacity),
    ...photo(item.photo_url === undefined ? was?.photo_url : item.photo_url, label),
  };
}

/** A table's name is what a guest's order and the floor plan find it by, so no other space may share it. */
function checkTableNames(items: readonly IVenueCapacityItem[]) {
  for (const table of items.filter((item) => item.kind === 'TABLE')) {
    if (items.filter((item) => keyOf(item.label) === keyOf(table.label)).length > 1) bad(`Two spaces are called ${table.label}. Give each its own name`);
  }
}

/**
 * The spaces a write carries, checked against the ones stored. Null when the
 * write did not include them.
 */
export function normalizeCapacityItems(items: unknown, stored: readonly IVenueCapacityItem[]): IVenueCapacityItem[] | null {
  if (!Array.isArray(items)) return null;
  const sent = (items as (CapacityItemInput | null)[])
    .map((item) => item ?? {})
    .filter((item) => text(item.label) || Number.isFinite(Math.trunc(Number(item.capacity))));
  if (sent.length > VENUE_CAPACITY_ITEM_LIMIT) bad(`At most ${VENUE_CAPACITY_ITEM_LIMIT} capacity entries are allowed`);
  const list = sent.map((item) => normalizeItem(item, stored));
  checkTableNames(list);
  return list;
}

export const totalCapacity = (items: readonly Pick<IVenueCapacityItem, 'capacity'>[]) => items.reduce((sum, item) => sum + item.capacity, 0);

/** One space as the apps read it. */
export const toCapacityItemPub = (item: IVenueCapacityItem) => ({
  label: item.label,
  capacity: item.capacity,
  kind: item.kind ?? null,
  kind_other: item.kind_other ?? '',
  photo_url: item.photo_url ?? '',
  ai_enabled: item.kind === 'TABLE' && item.ai_enabled !== false,
  table_id: item.table_id ? String(item.table_id) : null,
});

/** Guests see what a space is, never how the venue runs its floor. */
export const redactCapacityItemForPublic = (item: ReturnType<typeof toCapacityItemPub>) => ({ ...item, ai_enabled: false, table_id: null });

/** What the apps need to draw the space form without typing in a list or a limit of their own. */
export const venueSpaceConfig = () => ({
  space_kinds: VENUE_SPACE_KINDS,
  space_kind_other_max_length: VENUE_SPACE_KIND_OTHER_MAX,
  space_label_max_length: VENUE_CAPACITY_LABEL_MAX,
  space_capacity_max: VENUE_CAPACITY_MAX,
  table_label_max_length: TABLE_LABEL_MAX,
  table_seats_max: TABLE_SEATS_MAX,
});
