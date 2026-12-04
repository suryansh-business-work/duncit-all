import { z } from 'zod';

import type { Translate } from './translate';

/** The server's note limit on setClubHostEngagement. */
export const HOST_ENGAGEMENT_NOTE_MAX = 1000;

/** One engagement status a club admin can file a host under (configured in Pod Settings). */
export interface HostEngagementStatusOption {
  key: string;
  label: string;
  is_active: boolean;
}

/** The host-engagement form: the status the host is filed under and the club admin's note. */
export interface HostEngagementValues {
  status_key: string;
  note: string;
}

/**
 * Club Admin › Your Clubs › Hosts › one host: a status is required and the note
 * stays within the server's limit. Shared by the Partners console, mWeb and the
 * native app, so all three refuse the same values with the same sentence.
 */
export const makeHostEngagementSchema = (t: Translate) =>
  z.object({
    status_key: z.string().min(1, t('clubAdmin.hosts.statusRequired')),
    note: z.string().trim().max(HOST_ENGAGEMENT_NOTE_MAX, t('clubAdmin.hosts.noteTooLong')),
  });

/**
 * What the status picker offers: every ACTIVE status, plus the host's current
 * one when an admin has since switched it off — so the picker still shows what
 * they are filed under, marked as no longer offered, without offering it to
 * anyone else.
 */
export function engagementOptions<T extends HostEngagementStatusOption>(
  statuses: readonly T[],
  currentKey: string,
): T[] {
  return statuses.filter((status) => status.is_active || status.key === currentKey);
}

/** The form's starting values from what the host is filed under now (blank when unknown). */
export function hostEngagementValuesOf(
  host?: { engagement_status_key?: string | null; engagement_note?: string | null } | null,
): HostEngagementValues {
  return { status_key: host?.engagement_status_key ?? '', note: host?.engagement_note ?? '' };
}

/** The setClubHostEngagement variables: an empty note is sent as null (no note). */
export function toSetClubHostEngagementVariables(
  clubId: string,
  hostUserId: string,
  values: HostEngagementValues,
) {
  return {
    club_id: clubId,
    host_user_id: hostUserId,
    status_key: values.status_key,
    note: values.note || null,
  };
}
