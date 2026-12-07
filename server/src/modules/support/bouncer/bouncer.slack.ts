import { appDateTime, type AppInstant } from '@utils/app-time';
import { queueSlackAlert } from '@modules/platform/slack/alerts/slackAlert.notify';

/** The fields of an SOS / callback pub that the Slack post reads. */
interface PersonPub {
  id: string;
  ticket_no: string;
  user?: { name?: string | null; phone?: string | null } | null;
  pod?: { title?: string | null; venue_name?: string | null; club_name?: string | null; starts_at?: AppInstant } | null;
  contact_phone?: string | null;
}

/** A map link anyone in the channel can open, or nothing when the phone sent no fix. */
const mapLink = (location: { lat: number; lng: number } | null | undefined): string =>
  location ? `https://www.google.com/maps/search/?api=1&query=${location.lat},${location.lng}` : '';

const startsAt = (value: AppInstant): string => (value ? appDateTime(value) : '');

/** Announce a raised SOS on Support's SOS channel. Fire and forget. */
export function announceSos(
  pub: PersonPub & { message?: string | null; location?: { lat: number; lng: number } | null }
): void {
  queueSlackAlert({
    event: 'SUPPORT_SOS',
    entityId: pub.id,
    reference: pub.ticket_no,
    path: `/sos/${pub.id}`,
    summary: pub.message,
    fields: [
      { label: 'email.slackAlert.field.user', value: pub.user?.name },
      { label: 'email.slackAlert.field.phone', value: pub.contact_phone || pub.user?.phone },
      { label: 'email.slackAlert.field.pod', value: pub.pod?.title },
      { label: 'email.slackAlert.field.venue', value: pub.pod?.venue_name },
      { label: 'email.slackAlert.field.club', value: pub.pod?.club_name },
      { label: 'email.slackAlert.field.startsAt', value: startsAt(pub.pod?.starts_at) },
      { label: 'email.slackAlert.field.location', value: mapLink(pub.location) },
    ],
  });
}

/** Announce a callback request on Support's callbacks channel. Fire and forget. */
export function announceCallback(pub: PersonPub & { reason?: string | null }): void {
  queueSlackAlert({
    event: 'SUPPORT_CALLBACK',
    entityId: pub.id,
    reference: pub.ticket_no,
    path: `/callbacks/${pub.id}`,
    summary: pub.reason,
    fields: [
      { label: 'email.slackAlert.field.user', value: pub.user?.name },
      { label: 'email.slackAlert.field.phone', value: pub.contact_phone || pub.user?.phone },
      { label: 'email.slackAlert.field.pod', value: pub.pod?.title },
      { label: 'email.slackAlert.field.startsAt', value: startsAt(pub.pod?.starts_at) },
    ],
  });
}
