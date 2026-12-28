import { z } from 'zod';
import { isVenueTableLabel, toDigits } from '@duncit/regex';

import type { Translate } from './translate';

/** What a "How many people?" box keeps of what is typed. */
export { toDigits as onlyDigits } from '@duncit/regex';

/**
 * "Your spaces": one space of a venue as every surface adds and edits it — the
 * Partner app, the Venues and Onboarding consoles, mWeb and the native apps.
 * What it is for comes first; a table then offers the AI switch, and Other asks
 * what it is. The server (`normalizeCapacityItems`) checks every rule again.
 */

/** The kind that is also a table on the floor plan, and the only one with an AI switch. */
export const SPACE_TABLE = 'TABLE';
/** The kind the venue names in its own words. */
export const SPACE_OTHER = 'OTHER';

export interface VenueSpaceValues {
  /** One of `venueRegistrationConfig.space_kinds`; empty until it is picked (a space saved before this was asked has none). */
  kind: string;
  kind_other: string;
  label: string;
  /** The number as typed. */
  capacity: string;
  photo_url: string;
  ai_enabled: boolean;
  /** The floor-plan table this space is; sent back so a renamed table stays the same table. */
  table_id: string | null;
}

/** A stored space, as `capacity_items` answers it. */
export interface VenueSpaceSource {
  label: string;
  capacity: number;
  kind?: string | null;
  kind_other?: string | null;
  photo_url?: string | null;
  ai_enabled?: boolean | null;
  table_id?: string | null;
}

/** A new space. The AI switch starts on, and shows only once the kind is Table. */
export const BLANK_VENUE_SPACE: Readonly<VenueSpaceValues> = {
  kind: '',
  kind_other: '',
  label: '',
  capacity: '',
  photo_url: '',
  ai_enabled: true,
  table_id: null,
};

export const venueSpaceValues = (space: VenueSpaceSource): VenueSpaceValues => ({
  kind: space.kind ?? '',
  kind_other: space.kind_other ?? '',
  label: space.label,
  capacity: String(space.capacity),
  photo_url: space.photo_url ?? '',
  // A space that is not a table yet starts with the switch on, as a new one does.
  ai_enabled: space.kind === SPACE_TABLE ? Boolean(space.ai_enabled) : true,
  table_id: space.table_id ?? null,
});

export const venueSpacesOf = (venue: { capacity_items?: readonly VenueSpaceSource[] | null }): VenueSpaceValues[] =>
  (venue.capacity_items ?? []).map(venueSpaceValues);

/** One space as `VenueCapacityItemInput` takes it. */
export const toVenueSpaceInput = <K extends string = string>(space: VenueSpaceValues) => ({
  label: space.label.trim(),
  capacity: Number(space.capacity) || 0,
  // The picker only ever offers the server's own kinds.
  kind: (space.kind || null) as K | null,
  kind_other: space.kind === SPACE_OTHER ? space.kind_other.trim() : '',
  photo_url: space.photo_url,
  ai_enabled: space.kind === SPACE_TABLE && space.ai_enabled,
  table_id: space.table_id,
});

/** How many people all the spaces hold together. */
export const spacesTotal = (spaces: readonly Pick<VenueSpaceValues, 'capacity'>[]): number =>
  spaces.reduce((sum, space) => sum + (Number(space.capacity) || 0), 0);

/** What a space is, in words: its kind, the venue's own words for Other, or nothing when it was never asked. */
export function spaceKindLabel(t: Translate, space: Pick<VenueSpaceValues, 'kind' | 'kind_other'>): string {
  if (space.kind === SPACE_OTHER) return space.kind_other;
  return space.kind ? t(`partners.venueSpaces.kinds.${space.kind}`) : '';
}

/** One line under a space's name: "Table · 4 people", or only the people while its kind was never asked. */
export function spaceSummary(t: Translate, space: Pick<VenueSpaceValues, 'kind' | 'kind_other' | 'capacity'>): string {
  const count = Number(space.capacity);
  const people = count === 1 ? t('partners.venueSpaces.peopleOne') : t('partners.venueSpaces.people', { vars: { count } });
  return [spaceKindLabel(t, space), people].filter(Boolean).join(' · ');
}

/** The names the other spaces already use; pass the index being edited to leave its own out. */
export const takenSpaceNames = (spaces: readonly Pick<VenueSpaceValues, 'label'>[], editing: number | null): ReadonlySet<string> =>
  new Set(spaces.filter((_, index) => index !== editing).map((space) => space.label.trim().toLowerCase()));

/** The list with one space saved into it: replaced at `editing`, or added at the end. */
export const withSpace = (spaces: readonly VenueSpaceValues[], editing: number | null, space: VenueSpaceValues): VenueSpaceValues[] =>
  editing === null ? [...spaces, space] : spaces.map((row, index) => (index === editing ? space : row));

export const withoutSpace = (spaces: readonly VenueSpaceValues[], index: number): VenueSpaceValues[] => spaces.filter((_, at) => at !== index);

/** The server's bounds, from `venueRegistrationConfig`. */
export interface VenueSpaceLimits {
  space_kinds: readonly string[];
  capacity_item_limit: number;
  space_kind_other_max_length: number;
  space_label_max_length: number;
  space_capacity_max: number;
  table_label_max_length: number;
  table_seats_max: number;
}

const wholeNumber = (t: Translate) =>
  z
    .string()
    .trim()
    .min(1, t('partners.venueSpaces.peopleRequired'))
    .refine((raw) => toDigits(raw) === raw, t('partners.venueSpaces.peopleNumbersOnly'))
    .refine((raw) => raw === '' || Number(raw) !== 0, t('partners.venueSpaces.peopleMin'));

/** One space, checked as the server checks it. `taken` holds the names of the venue's other spaces. */
export const makeVenueSpaceSchema = (t: Translate, limits: VenueSpaceLimits, taken: ReadonlySet<string>) =>
  z
    .object({
      kind: z.string().min(1, t('partners.venueSpaces.kindRequired')),
      kind_other: z.string().trim(),
      label: z
        .string()
        .trim()
        .min(1, t('partners.venueSpaces.nameRequired'))
        .refine((name) => !taken.has(name.toLowerCase()), t('partners.venueSpaces.nameTaken')),
      capacity: wholeNumber(t),
      photo_url: z.string(),
      ai_enabled: z.boolean(),
      table_id: z.string().nullable(),
    })
    .superRefine((space, ctx) => {
      const table = space.kind === SPACE_TABLE;
      const wrong = (path: keyof VenueSpaceValues, message: string) => ctx.addIssue({ code: 'custom', path: [path], message });
      const nameMax = table ? limits.table_label_max_length : limits.space_label_max_length;
      const peopleMax = table ? limits.table_seats_max : limits.space_capacity_max;
      if (space.kind === SPACE_OTHER && !space.kind_other) wrong('kind_other', t('partners.venueSpaces.otherRequired'));
      if (space.kind_other.length > limits.space_kind_other_max_length) {
        wrong('kind_other', t('partners.venueSpaces.tooLong', { vars: { max: limits.space_kind_other_max_length } }));
      }
      if (space.label.length > nameMax) wrong('label', t('partners.venueSpaces.tooLong', { vars: { max: nameMax } }));
      else if (table && space.label && !isVenueTableLabel(space.label)) wrong('label', t('partners.venueSpaces.tableNameLetters'));
      if (Number(space.capacity) > peopleMax) wrong('capacity', t('partners.venueSpaces.peopleMax', { vars: { max: peopleMax } }));
    });

/** The venue's type on its own, saved apart from its spaces. */
export const makeVenueTypeSchema = (t: Translate) =>
  z.object({ venue_type: z.string().trim().min(1, t('partners.venueSetup.venueTypeRequired')) });

export type VenueTypeValues = z.infer<ReturnType<typeof makeVenueTypeSchema>>;
