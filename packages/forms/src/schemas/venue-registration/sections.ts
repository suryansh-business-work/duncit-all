import type { RegisterVenueMode, VenueSectionKey } from './values';

export interface VenueSectionDef {
  key: VenueSectionKey;
  /** `partners.registerVenuePage.*` keys of its name and of the line under it. */
  labelKey: string;
  hintKey: string;
}

/**
 * The registration sections, in order. A venue's type, capacity, food,
 * amenities and holidays are set up from Venue Options instead, so registering
 * asks only who and where.
 */
export const VENUE_SECTIONS: readonly VenueSectionDef[] = [
  { key: 'details', labelKey: 'partners.registerVenuePage.sections.details', hintKey: 'partners.registerVenuePage.sections.detailsHint' },
  { key: 'documents', labelKey: 'partners.registerVenuePage.sections.documents', hintKey: 'partners.registerVenuePage.sections.documentsHint' },
  { key: 'owner', labelKey: 'partners.registerVenuePage.sections.owner', hintKey: 'partners.registerVenuePage.sections.ownerHint' },
  { key: 'payout', labelKey: 'partners.registerVenuePage.sections.payout', hintKey: 'partners.registerVenuePage.sections.payoutHint' },
  { key: 'review', labelKey: 'partners.registerVenuePage.sections.review', hintKey: 'partners.registerVenuePage.sections.reviewHint' },
];

/** Sections shown for the mode: an approved venue has nothing to submit, so
 * Review & Submit disappears; everything else stays navigable. */
export const sectionsForMode = (mode: RegisterVenueMode): readonly VenueSectionDef[] =>
  mode === 'edit-approved' ? VENUE_SECTIONS.filter((section) => section.key !== 'review') : VENUE_SECTIONS;
