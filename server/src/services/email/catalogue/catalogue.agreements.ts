/**
 * The booking-agreement emails: the host and the venue agreed a booking, and
 * each gets the contract — the agreed terms in a few plain rows, their own
 * payout range (only theirs), the go-ahead rule and the PDF attached.
 *
 * Both mirror a WhatsApp scenario (`waEvent`): the first eight `vars` are its
 * params, in order, and the rest are email-only.
 */
import { closing, cta, detailRows, introBlock, shell } from './mjml';
import { FIELD, FOOTER } from './catalogue.copy';
import { v, type EmailDef } from './catalogue.types';

function agreementBody(copyKey: string, partyKey: string, partyVar: string): string {
  return shell(
    `${copyKey}.title`,
    [
      introBlock({ title: `{{t:${copyKey}.title}}`, nameVar: 'name', body: `{{t:${copyKey}.body}}` }),
      detailRows([
        { labelKey: FIELD.pod, valueVar: 'pod' },
        { labelKey: partyKey, valueVar: partyVar },
        { labelKey: FIELD.date, valueVar: 'date' },
        { labelKey: FIELD.time, valueVar: 'time' },
        { labelKey: 'email.venueAgreement.number', valueVar: 'agreement_no' },
        { labelKey: 'email.venueAgreement.goAhead', valueVar: 'go_ahead' },
        { labelKey: 'email.venueAgreement.payout', valueVar: 'payout_range' },
      ]),
      cta('email.venueAgreement.cta', 'view_url'),
      closing('email.venueAgreement.help'),
    ].join('\n'),
    `${copyKey}.body`
  );
}

/** The eight values both WhatsApp twins send, documented once. */
const sharedVars = (reader: 'host' | 'venue') => [
  v('name', 'The reader’s first name.', reader === 'host' ? 'Rohit' : 'Meera'),
  v('pod', 'The pod booked.', 'Sketch Together'),
  v('venue', 'The venue booked.', 'Dek Cafe'),
  v('date', 'The booking’s date, already formatted.', '24 Aug 2026'),
  v('time', 'The booking’s start and end, already formatted.', '7:00 PM – 9:00 PM'),
  v('agreement_no', 'The agreement number printed on the PDF.', 'AGR-20260820-9F3A1C2B'),
  v('payout_range', 'The reader’s own net payout: when the pod goes ahead – when every seat sells.', '₹916 – ₹2,136'),
  v('view_url', 'A link to the reader’s copy of the agreement PDF (seven days).', 'https://api.duncit.com/agreements/…/agreement.pdf'),
];

const extraVars = [
  v('host', 'The pod’s lead host.', 'Rohit Sharma'),
  v('go_ahead', 'The go-ahead rule in one line, or “—” when the host set no minimum.', '8 paid guests by 23 Aug 2026, 7:00 PM, else a 100% refund to every guest'),
  v('chat_url', 'The venue chat for this booking.', 'https://duncit.com/venue-chat/64f…'),
];

export const VENUE_AGREEMENT_EMAILS: readonly EmailDef[] = [
  {
    slug: 'host-venue-agreement',
    name: 'Host: Booking Agreement (Contract)',
    description:
      'Every host of a pod, once the venue and the host have both agreed the booking. Carries the agreed terms, the go-ahead rule and the host’s own payout range, with the agreement PDF attached.',
    audience: 'HOST',
    category: 'transactional',
    fires: 'The host and the venue agree a booking (either side accepts, or the venue auto-accepts)',
    waEvent: 'HOST_VENUE_AGREEMENT',
    subject: 'Agreed terms for {{pod}}',
    footerNote: FOOTER.host,
    vars: [...sharedVars('host'), ...extraVars],
    mjml: agreementBody('email.hostVenueAgreement', 'email.venueAgreement.venue', 'venue'),
  },
  {
    slug: 'venue-booking-agreement',
    name: 'Venue: Booking Agreement (Contract)',
    description:
      'The venue owner, once the venue and the host have both agreed a booking. Carries the agreed terms, the go-ahead rule and the venue’s own payout range, with the agreement PDF attached.',
    audience: 'VENUE',
    category: 'transactional',
    fires: 'The host and the venue agree a booking (either side accepts, or the venue auto-accepts)',
    waEvent: 'VENUE_BOOKING_AGREEMENT',
    subject: 'Agreed terms for {{pod}}',
    footerNote: FOOTER.venue,
    vars: [...sharedVars('venue'), ...extraVars],
    mjml: agreementBody('email.venueBookingAgreement', 'email.venueAgreement.host', 'host'),
  },
];

/** Their English copy (rule 38) — spread into EMAIL_FALLBACK with the rest of the catalogue's. */
export const VENUE_AGREEMENT_EMAIL_FALLBACK: Record<string, string> = {
  'email.hostVenueAgreement.title': 'Your booking is agreed',
  'email.hostVenueAgreement.body': 'You and the venue agreed the terms below. Your contract is attached as a PDF.',
  'email.venueBookingAgreement.title': 'A booking is agreed',
  'email.venueBookingAgreement.body': 'You and the host agreed the terms below. Your contract is attached as a PDF.',
  'email.venueAgreement.venue': 'Venue',
  'email.venueAgreement.host': 'Host',
  'email.venueAgreement.number': 'Agreement number',
  'email.venueAgreement.goAhead': 'Pod goes ahead at',
  'email.venueAgreement.payout': 'Your net payout',
  'email.venueAgreement.cta': 'View agreement & your private payout',
  'email.venueAgreement.help':
    'Your payout is only on your copy. It is an estimate after GST, fees and commission, and settles on the guests who pay.',
};
