import { z } from 'zod';

import type { Translate } from '@/i18n/fallback';
import {
  VenueComplaintStatus,
  VenueReplyStyle,
  VenueReviewSource,
} from '@/generated/graphql/graphql';

/** The server's own limits (venueReputation/reputation.service.ts, reputation.reviews.ts). */
export const REPUTATION_LIMITS = {
  replyMin: 2,
  replyMax: 4000,
  assigneeMax: 80,
  noteMax: 1000,
  brandVoiceMax: 300,
  placeIdMax: 200,
  refMax: 40,
} as const;

const tooLong = (t: Translate, key: string, max: number) => t(key, { vars: { max: String(max) } });

/** A reply to a Google review: required, and no longer than Google takes. */
export function makeReplySchema(t: Translate) {
  const { replyMin, replyMax } = REPUTATION_LIMITS;
  return z.object({
    text: z
      .string()
      .trim()
      .min(replyMin, { error: t('venueReputation.reviews.replyRequired') })
      .max(replyMax, { error: tooLong(t, 'venueReputation.reviews.replyTooLong', replyMax) }),
  });
}
export type ReplyValues = z.infer<ReturnType<typeof makeReplySchema>>;

/** A complaint's status, who has it and a note for the team. */
export function makeComplaintSchema(t: Translate) {
  const { assigneeMax, noteMax } = REPUTATION_LIMITS;
  return z.object({
    status: z.enum(VenueComplaintStatus),
    assignee: z
      .string()
      .trim()
      .max(assigneeMax, {
        error: tooLong(t, 'venueReputation.feedback.assigneeTooLong', assigneeMax),
      }),
    note: z
      .string()
      .trim()
      .max(noteMax, { error: tooLong(t, 'venueReputation.feedback.noteTooLong', noteMax) }),
  });
}
export type ComplaintValues = z.infer<ReturnType<typeof makeComplaintSchema>>;

/** The venue's reputation settings. The server checks the place id's shape. */
export function makeSettingsSchema(t: Translate) {
  const { brandVoiceMax, placeIdMax } = REPUTATION_LIMITS;
  return z.object({
    google_place_id: z
      .string()
      .trim()
      .max(placeIdMax, { error: t('venueReputation.settings.placeIdInvalid') }),
    ai_enabled: z.boolean(),
    brand_voice: z
      .string()
      .trim()
      .max(brandVoiceMax, {
        error: tooLong(t, 'venueReputation.settings.brandVoiceTooLong', brandVoiceMax),
      }),
    reply_style: z.enum(VenueReplyStyle),
    complaints_enabled: z.boolean(),
  });
}
export type SettingsValues = z.infer<ReturnType<typeof makeSettingsSchema>>;

/** Where a review QR goes, and an optional label so its scans count apart. */
export function makeReviewLinkSchema(t: Translate) {
  const { refMax } = REPUTATION_LIMITS;
  return z.object({
    source: z.enum(VenueReviewSource),
    ref: z
      .string()
      .trim()
      .max(refMax, { error: tooLong(t, 'venueReputation.links.refTooLong', refMax) }),
  });
}
export type ReviewLinkValues = z.infer<ReturnType<typeof makeReviewLinkSchema>>;
