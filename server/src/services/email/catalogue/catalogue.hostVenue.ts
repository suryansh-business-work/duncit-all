/**
 * What a host is told when Duncit reviews their own venue: the in-app and push
 * words, and the email that carries the reason for a rejection.
 */
import { FIELD, FOOTER } from './catalogue.copy';
import { defineEmail, v, type EmailDef } from './catalogue.types';
import { STOPPED } from './mjml';

export const HOST_VENUE_EMAILS: readonly EmailDef[] = [
  defineEmail({
    slug: 'host-venue-rejected',
    name: 'Host: External Venue Not Approved',
    description: 'The pod’s lead host, when Duncit rejects their external venue, with the reason.',
    audience: 'HOST',
    category: 'notification',
    fires: 'A reviewer rejects a pod’s external venue in Pods › External venue reviews',
    subject: 'Venue not approved: {{pod}}',
    footerNote: FOOTER.podHosted,
    vars: [
      v('name', 'The host’s first name.', 'Meera'),
      v('pod', 'The pod’s title.', 'Sunday Sketch Meet'),
      v('venue', 'The external venue the host chose.', 'Rooftop at 12 Park Road'),
      v('reason', 'Why it was not approved, in the host’s language.', 'No venue photos. Add clear photos of the space.'),
      v('pod_url', 'Opens the pod so the host can fix or change the venue.', 'https://duncit.com/host/pod-pending/64f…'),
    ],
    body: {
      copyKey: 'email.hostVenueRejected',
      nameVar: 'name',
      tone: STOPPED,
      calloutLabelKey: FIELD.reason,
      calloutVar: 'reason',
      rows: [
        { labelKey: FIELD.pod, valueVar: 'pod' },
        { labelKey: 'email.hostVenueRejected.venue', valueVar: 'venue' },
      ],
      ctaKey: 'email.hostVenueRejected.cta',
      ctaVar: 'pod_url',
    },
  }),
];

/** English copy (rule 38) — spread into EMAIL_FALLBACK, so it is seeded and translatable. */
export const HOST_VENUE_FALLBACK: Record<string, string> = {
  'email.hostVenue.approvedTitle': 'Venue approved: {pod}',
  'email.hostVenue.approvedBody': '{venue} passed Duncit’s review. Your pod is now live and open for booking.',
  'email.hostVenue.rejectedTitle': 'Venue not approved: {pod}',
  'email.hostVenue.rejectedBody': 'Reason: {reason} Open the pod to correct the venue or choose another one.',
  'email.hostVenue.expiredTitle': 'Pod closed: {pod}',
  'email.hostVenue.expiredBody':
    'The date of your pod passed before {venue} was approved. Nothing was sold. Create it again with a new date; your venue is saved.',
  'email.hostVenue.expiredReason': 'The pod’s date passed before the venue was approved.',
  'email.hostVenue.reasons.NOT_ENOUGH_DETAILS': 'Not enough details. Add the full address and a landmark.',
  'email.hostVenue.reasons.NO_PHOTOS': 'No venue photos. Add clear photos of the space.',
  'email.hostVenue.reasons.UNSUITABLE': 'This venue does not look suitable for the pod. Choose another one.',
  'email.hostVenue.reasons.NOT_FOUND': 'The venue could not be found. Pick it from Google or correct the address.',
  'email.hostVenueRejected.title': 'Your venue was not approved',
  'email.hostVenueRejected.body':
    'Your pod is not on sale yet. Correct this venue or choose another one, and send it to us again.',
  'email.hostVenueRejected.venue': 'Venue',
  'email.hostVenueRejected.cta': 'Fix the venue and resend',
};
