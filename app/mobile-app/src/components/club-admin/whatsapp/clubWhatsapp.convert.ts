import type { ResultOf } from '@graphql-typed-document-node/core';
import {
  CLUB_WA_FOLLOWER_MODES,
  type ClubWaFollowerMode,
  type ClubWaSettingsFormInput,
  type ClubWaSettingsInput,
  type ClubWaSettingsSource,
  type ClubWaSettingsValues,
  type ClubWaTrigger,
} from '@duncit/forms/schemas';

import {
  ClubWhatsappTrigger,
  WhatsappProvider,
  type ClubWhatsappSettingsInput,
} from '@/generated/graphql/graphql';
import type {
  ClubWhatsappGroupChoicesDocument,
  ClubWhatsappSettingsDocument,
} from '@/graphql/club-whatsapp';

/**
 * The glue between the generated documents and the shared club WhatsApp rules
 * in `@duncit/forms/schemas`: the codegen speaks enums and plain strings, the
 * rules speak the server's literal values. Nothing here decides a rule.
 */

export type ClubWhatsappSettingsRow = ResultOf<
  typeof ClubWhatsappSettingsDocument
>['clubWhatsappSettings'];
export type ClubWhatsappGroupChoice = ResultOf<
  typeof ClubWhatsappGroupChoicesDocument
>['clubWhatsappGroupChoices'][number];

/** Every trigger's generated enum value, spelled out so a new one fails the typecheck. */
const TRIGGER_ENUM: Readonly<Record<ClubWaTrigger, ClubWhatsappTrigger>> = {
  MEMBER_JOINED: ClubWhatsappTrigger.MemberJoined,
  FREE_BOOKING_CONFIRMED: ClubWhatsappTrigger.FreeBookingConfirmed,
  PAID_BOOKING_CONFIRMED: ClubWhatsappTrigger.PaidBookingConfirmed,
  POD_PUBLISHED: ClubWhatsappTrigger.PodPublished,
  POD_SOLD_OUT: ClubWhatsappTrigger.PodSoldOut,
  ATTENDEE_BACKOUT: ClubWhatsappTrigger.AttendeeBackout,
  REFUND_PROCESSED: ClubWhatsappTrigger.RefundProcessed,
  POD_CANCELLED: ClubWhatsappTrigger.PodCancelled,
  POD_RESCHEDULED: ClubWhatsappTrigger.PodRescheduled,
  POD_REMINDER: ClubWhatsappTrigger.PodReminder,
};

/** The schema types the mode as a plain string; anything unknown reads as off. */
function followerMode(value: string): ClubWaFollowerMode {
  return CLUB_WA_FOLLOWER_MODES.find((mode) => mode === value) ?? 'OFF';
}

/** The stored settings, in the shape the shared converters read. */
export function toSettingsSource(row: ClubWhatsappSettingsRow): ClubWaSettingsSource {
  return { ...row, follower_update_mode: followerMode(row.follower_update_mode) };
}

/** What the save mutation takes, with the generated enums. */
export function toSaveInput(input: ClubWaSettingsInput): ClubWhatsappSettingsInput {
  return {
    ...input,
    group_provider: WhatsappProvider.Openwa,
    triggers: input.triggers.map(({ trigger, enabled }) => ({
      trigger: TRIGGER_ENUM[trigger],
      enabled,
    })),
  };
}

/** The form's starting values: the number boxes hold their text, as a typed value would. */
export function toSettingsBoxes(values: ClubWaSettingsValues): ClubWaSettingsFormInput {
  return {
    ...values,
    follower_update_every: String(values.follower_update_every),
    destinations: values.destinations.map((entry) => ({
      ...entry,
      min_interval_minutes: String(entry.min_interval_minutes),
    })),
  };
}

/** "Group · Community · +91…", the way the MUI picker names a group. */
export function groupLabel(choice: ClubWhatsappGroupChoice): string {
  return [choice.name || choice.group_jid, choice.community_name, `+${choice.account_phone}`]
    .filter(Boolean)
    .join(' · ');
}
