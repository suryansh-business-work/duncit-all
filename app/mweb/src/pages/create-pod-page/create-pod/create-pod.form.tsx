import { z } from 'zod';
import { freeJustificationFields } from '@duncit/forms/schemas';
import { DEFAULT_SMART_INCENTIVE_MAX_PCT, POD_DESCRIPTION_MIN, POD_TITLE_MAX, POD_TITLE_MIN } from '@duncit/utils';
import { fallbackT, type Translate } from '../../../i18n/fallback';
import {
  refineFreeJustification,
  refinePodWindow,
  refinePublish,
  refineVenueOrMeeting,
  type OfferFloorOf,
  type OfferShortfallOf,
} from './create-pod.refine';
import { refineMinPaidGuests, type OwnVenueOf } from './create-pod.min-paid-guests';
import { refineSmartIncentive } from './create-pod.smart-incentive';

export { hasImageLine, buildCreatePodInput, buildModerationInput, MODERATION_FIELD_MAP } from './create-pod.payload';
export {
  STEP_FIELDS,
  STEP_TITLE_KEYS,
  STEP_SUBTITLE_KEYS,
  stepTitleKey,
  stepSubtitleKey,
  STEP_TITLES,
  STEP_SUBTITLES,
  stepForField,
  stepFieldsFor,
} from './create-pod.steps';
export { hostCategoryKeyOf, filterClubs } from './create-pod.clubs';
export { serializeDraft, hydrateDraft } from './create-pod.draft';

export { MIN_POD_DURATION_MINUTES } from './create-pod.refine';

/** Zod schema for the host Create Pod stepper — mirrors the server's
 * createPartnerPod rules (venue for physical, link for virtual, paid amounts).
 *
 * The messages are copy, so they come from the shared catalogue (rule 38): the
 * stepper passes its live `t`, and the export below resolves against the
 * bundled English for callers that parse the schema outside React.
 * `smartIncentiveMaxPct` is Loyalty > Smart Incentive's `max_discount_pct`, or
 * null while the programme is not known to be on (its editor is hidden then).
 * `offerFloor` is the picked venue's business amount on the offer's basis: an
 * offer below it cannot leave the offer step, nor can one short of the venue's
 * minimum spend (`offerShortfall`). `minAdvance` is the host's
 * Minimum Advance Days (null until known): a start before its first day is
 * refused, as the server refuses it. `ownVenueOf` says whether the picked
 * venue is the host's own: no minimum paid guests is asked there. */
export function makeCreatePodSchema(
  t: Translate = fallbackT,
  smartIncentiveMaxPct: number | null = DEFAULT_SMART_INCENTIVE_MAX_PCT,
  offerFloor: OfferFloorOf = () => null,
  minAdvance: { days: number; startMs: number } | null = null,
  offerShortfall: OfferShortfallOf = () => null,
  ownVenueOf: OwnVenueOf = () => false,
) {
  return z
    .object({
      location_id: z.string().min(1, t('mweb.createPod.validation.locationRequired')),
      locality: z.string(),
      // Required in the SCHEMA, not just by a marker on the label: a pod without
      // a category can't be matched to clubs or products, and the stepper's own
      // guard only fired when the host already had categories to choose from.
      host_category_key: z.string().min(1, t('mweb.createPod.validation.categoryRequired')),
      pod_title: z
        .string()
        .trim()
        .min(POD_TITLE_MIN, t('mweb.createPod.validation.titleShort'))
        .max(POD_TITLE_MAX, t('mweb.createPod.validation.titleLong')),
      club_id: z.string().min(1, t('mweb.createPod.validation.clubRequired')),
      pod_mode: z.enum(['PHYSICAL', 'VIRTUAL']),
      venue_id: z.string(),
      venue_slot_id: z.string(),
      // The host's own venue — shape only, checked in refineVenueOrMeeting.
      venue_source: z.enum(['DUNCIT', 'OWN']),
      own_venue_name: z.string(),
      own_venue_address: z.string(),
      own_venue_landmark: z.string(),
      own_venue_place_id: z.string(),
      own_venue_images: z.string(),
      // Hidden; '' when the pod answers no Pod Request (old drafts hydrate over the blank form).
      partner_request_id: z.string(),
      meeting_platform: z.string().trim().max(80),
      meeting_url: z.string().trim(),
      meeting_notes: z.string().trim().max(1000),
      pod_description: z.string().trim().min(POD_DESCRIPTION_MIN, t('mweb.createPod.validation.descriptionShort')),
      pod_info: z.string().max(2000),
      // Nullable in the SHAPE and required in superRefine: Zod 4 skips every
      // refinement once a type check fails, so a blank start (null) used to hide
      // the venue, space and slot messages — Next on an empty Where & when did
      // nothing visible. Native keeps its dates as text and never had the gap.
      pod_date_time: z.date().nullable(),
      pod_end_date_time: z.date().nullable(),
      pod_type: z.string().min(1, t('mweb.createPod.validation.podTypeRequired')),
      pod_amount: z
        .number({ error: t('mweb.createPod.validation.amountNumber') })
        .min(0)
        .max(1999)
        .nullable(),
      venue_space_label: z.string(),
      venue_booking_pets: z.boolean(),
      venue_offer_model: z.string(),
      venue_offer_rate: z.string(),
      // Shape only — an offer's ask is checked in refineVenueOffer (a virtual
      // pod or a held slot asks the venue nothing).
      venue_offer_offerings: z.string(),
      venue_offer_note: z.string(),
      // Shape only — checked in refineMinPaidGuests (a paid pod's priced offer).
      min_paid_guests: z.string(),
      no_of_spots: z
        .number({ error: t('mweb.createPod.validation.spotsNumber') })
        .min(0)
        .max(10000),
      pod_hashtag_text: z.string().max(500),
      media_text: z.string(),
      reel_url: z.string(),
      what_this_pod_offers: z
        .array(z.string().trim().min(1).max(40))
        .min(1, t('mweb.createPod.validation.offersRequired'))
        .max(20),
      available_perks: z.array(z.string().trim().min(1).max(40)).max(20),
      products_enabled: z.boolean(),
      product_requests: z
        .array(
          z.object({
            product_id: z.string().min(1, t('podProduct.selectFirst')),
            quantity: z
              .number({ error: t('mweb.createPod.validation.quantityRequired') })
              .min(1)
              .max(10000),
          })
        )
        .max(20),
      place_charges: z
        .array(
          z.object({
            label: z.string().trim().min(1, t('mweb.createPod.validation.chargeLabelRequired')).max(80),
            amount: z
              .number({ error: t('mweb.createPod.validation.amountNumber') })
              .min(0)
              .max(100000),
            note: z.string().trim().max(200),
            is_mandatory: z.boolean().nullish(),
          })
        )
        .max(10),
      // Shape only — the percentage is checked in refineSmartIncentive below.
      smart_incentive_enabled: z.boolean(),
      smart_incentive_pct: z.string(),
      payment_terms: z.string().max(4000),
      agreed_to_terms: z.boolean(),
      // Shape only — asked while the pod or its venue is free (refineFreeJustification).
      ...freeJustificationFields,
    })
    .superRefine((values, ctx) => {
      refineVenueOrMeeting(values, ctx, t, { floor: offerFloor, shortfall: offerShortfall });
      refineMinPaidGuests(values, ctx, t, ownVenueOf(values));
      refineFreeJustification(values, ctx, t);
      refinePodWindow(values, ctx, t, minAdvance);
      refinePublish(values, ctx, t);
      refineSmartIncentive(values, ctx, t, smartIncentiveMaxPct);
    });
}

/** The schema resolved against the bundled English — for callers that parse it
 * outside React (and the module-level export the stepper's tests use). */
export const createPodSchema = makeCreatePodSchema();

/** The rules the "AI monitoring" chip's guidelines dialog lists, one catalogue
 * key per rule so a translator edits the same rows an admin sees. */
export const POD_GUIDELINE_RULE_KEYS = [
  'mweb.createPod.guidelinesRule1',
  'mweb.createPod.guidelinesRule2',
  'mweb.createPod.guidelinesRule3',
  'mweb.createPod.guidelinesRule4',
  'mweb.createPod.guidelinesRule5',
  'mweb.createPod.guidelinesRule6',
];

