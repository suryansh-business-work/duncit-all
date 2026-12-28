import type { z } from 'zod';
import { toApprovedUpdateInput, toStep1Input, toStep2Input, toStep3Input, type ApprovedSectionKey } from './mappers';
import { SECTION_FIELDS, type makeVenueRegistrationSchema } from './schema';
import { VENUE_SECTIONS } from './sections';
import type { RegisterVenueValues, VenueSectionKey } from './values';

/** The sections that hold fields of the form. */
export type EditableSectionKey = Exclude<VenueSectionKey, 'review' | 'leaves'>;
export type SectionState = 'complete' | 'incomplete';

/** Sections updateApprovedVenue can persist — the ones the approved form shows
 * its save bar on (payout is locked post-approval). */
export const APPROVED_EDIT_SECTIONS: ReadonlySet<VenueSectionKey> = new Set<EditableSectionKey>(['details', 'documents', 'owner']);

/** Fields the approved-edit form locks and never persists — a venue approved
 * before they became mandatory (or, for its categories, before today's cap)
 * must still be able to save its section. */
const APPROVED_LOCKED_FIELDS = new Set<keyof RegisterVenueValues>(['gstin', 'pan', 'has_gstin', 'has_pan', 'venue_categories']);

/** What a save of an approved venue's section checks: its fields that are still open. */
export const approvedSectionFields = (section: EditableSectionKey) =>
  SECTION_FIELDS[section].filter((field) => !APPROVED_LOCKED_FIELDS.has(field));

/** The section after this one, review included; undefined after the last. */
export const sectionAfter = (section: VenueSectionKey): VenueSectionKey | undefined =>
  VENUE_SECTIONS[VENUE_SECTIONS.findIndex((item) => item.key === section) + 1]?.key;

/** Which sections still have something to fix, for the tick beside each. */
export function venueSectionStates(
  schema: ReturnType<typeof makeVenueRegistrationSchema>,
  values: RegisterVenueValues,
): Record<EditableSectionKey, SectionState> {
  const issues = schema.safeParse(values).error?.issues ?? [];
  const broken = new Set(issues.map((issue: z.core.$ZodIssue) => String(issue.path[0])));
  const stateOf = (section: EditableSectionKey): SectionState =>
    SECTION_FIELDS[section].some((field) => broken.has(field)) ? 'incomplete' : 'complete';
  return {
    details: stateOf('details'),
    'type-capacity': stateOf('type-capacity'),
    food: stateOf('food'),
    amenities: stateOf('amenities'),
    documents: stateOf('documents'),
    owner: stateOf('owner'),
    payout: stateOf('payout'),
  };
}

/** The server's five writes, however the app sends them (Apollo on the web, graphql-request on the phone). */
export interface VenueRegistrationApi {
  /** `submitVenueStep1`; answers the venue's id. */
  saveDetails: (input: ReturnType<typeof toStep1Input>, venueId: string | null) => Promise<string | null | undefined>;
  /** `submitVenueStep2`. */
  saveDocuments: (input: ReturnType<typeof toStep2Input>, venueId: string | null) => Promise<unknown>;
  /** `submitVenueStep3`: the owner and their payout method. */
  saveOwner: (input: ReturnType<typeof toStep3Input>, venueId: string | null) => Promise<unknown>;
  /** `submitVenueFinal`; answers the submitted venue's id. */
  submit: (venueId: string | null) => Promise<string | null | undefined>;
  /** `updateApprovedVenue`. */
  updateApproved: (input: ReturnType<typeof toApprovedUpdateInput>, venueId: string) => Promise<unknown>;
}

export interface VenueRegistrationSave {
  values: RegisterVenueValues;
  /** The venue being edited, or null before its first save. */
  venueId: string | null;
  accountEmail: string;
  /** Called as soon as the details are stored, so a later step that fails cannot lose the new venue. */
  onVenueId: (venueId: string) => void;
}

async function saveDetails(api: VenueRegistrationApi, { values, venueId, onVenueId }: VenueRegistrationSave) {
  const id = await api.saveDetails(toStep1Input(values), venueId);
  if (id) onVenueId(id);
  return id ?? venueId;
}

/**
 * Saves one section of an application. The server stores the details first and
 * gates the later steps on them, so a new venue's documents or owner save its
 * details on the way.
 */
export async function saveVenueSection(api: VenueRegistrationApi, section: EditableSectionKey, save: VenueRegistrationSave) {
  if (section === 'details') {
    await saveDetails(api, save);
    return;
  }
  const id = save.venueId ?? (await saveDetails(api, save));
  if (section === 'documents') await api.saveDocuments(toStep2Input(save.values), id);
  else await api.saveOwner(toStep3Input(save.values, save.accountEmail), id);
}

/** Saves an approved venue's section: only what stays open after approval. */
export const saveApprovedVenueSection = (
  api: VenueRegistrationApi,
  section: ApprovedSectionKey,
  save: Pick<VenueRegistrationSave, 'values'> & { venueId: string; originalDocCount: number },
) => api.updateApproved(toApprovedUpdateInput(section, save.values, save.originalDocCount), save.venueId);

/** Stores every step from the form as it stands, so no unsaved edit is dropped,
 * then sends the venue for review. Answers the submitted venue's id. */
export async function submitVenueRegistration(api: VenueRegistrationApi, save: VenueRegistrationSave) {
  const id = await saveDetails(api, save);
  await api.saveDocuments(toStep2Input(save.values), id);
  await api.saveOwner(toStep3Input(save.values, save.accountEmail), id);
  return (await api.submit(id)) ?? id;
}
