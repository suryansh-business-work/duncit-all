import { LIVE } from './mjml';
import { FOOTER } from './catalogue.copy';
import { defineEmail, v, type EmailDef, type EmailVar } from './catalogue.types';

/**
 * Loyalty's commission offers: the host (or the venue owner) who was given one
 * learns what Duncit will not charge, on how many pods and until when. Each is
 * the email twin of a WhatsApp event (same moment, same values in the same
 * order — see `WA_EVENTS`), sent by `commissionOffer.notify` through
 * `notifyEvent`.
 */

const F = {
  benefit: 'email.commissionOffer.benefit',
  validOn: 'email.commissionOffer.validOn',
  starts: 'email.commissionOffer.starts',
  ends: 'email.commissionOffer.ends',
  venue: 'email.commissionOffer.venue',
  description: 'email.commissionOffer.about',
} as const;

const NAME = v('name', 'The reader’s name.', 'Rohit Sharma');
const OFFER = v('offer', 'The campaign’s name.', 'Diwali zero commission');
const BENEFIT = v('benefit', 'What Duncit does not charge, in words.', 'No Duncit platform fee and host commission');
const STARTS = v('starts', 'When it starts, already formatted.', '1 Dec 2026, 12:00 AM');
const ENDS = v('ends', 'When it ends, already formatted.', '31 Dec 2026, 11:59 PM');
const DESCRIPTION: EmailVar = v('description', 'The campaign’s description (escaped by the sender).', 'Our thank-you for hosting with us this year.');

const offerRows = [
  { labelKey: F.benefit, valueVar: 'benefit' },
  { labelKey: F.validOn, valueVar: 'pods' },
  { labelKey: F.starts, valueVar: 'starts' },
  { labelKey: F.ends, valueVar: 'ends' },
  { labelKey: F.description, valueVar: 'description' },
];

export const COMMISSION_OFFER_EMAILS: readonly EmailDef[] = [
  defineEmail({
    slug: 'host-commission-offer',
    name: 'Host: Commission Offer',
    description:
      'A host who was given a commission offer in Loyalty: what Duncit will not charge, on how many of their next pods, and until when. The button opens Create a Pod, where the offer is applied on its own.',
    audience: 'HOST',
    category: 'notification',
    fires: 'A Loyalty commission offer is published, or a host is added to one',
    waEvent: 'HOST_COMMISSION_OFFER',
    subject: '{{offer}}: {{benefit}}',
    footerNote: FOOTER.host,
    vars: [
      NAME,
      OFFER,
      BENEFIT,
      v('pods', 'How many pods it covers, in words.', 'your next 5 pods'),
      STARTS,
      ENDS,
      v('link', 'Create a Pod, on mWeb or in the app.', 'https://mweb.duncit.com/create-pod'),
      DESCRIPTION,
    ],
    body: {
      copyKey: 'email.hostCommissionOffer',
      nameVar: 'name',
      tone: LIVE,
      calloutLabelKey: 'email.commissionOffer.offer',
      calloutVar: 'offer',
      rows: offerRows,
      ctaKey: 'email.commissionOffer.ctaHost',
      ctaVar: 'link',
      helpKey: 'email.commissionOffer.help',
    },
  }),
  defineEmail({
    slug: 'venue-commission-offer',
    name: 'Venue: Commission Offer',
    description:
      'The owner of a venue that was given a commission offer in Loyalty: what Duncit will not charge, on how many pods at the venue, and until when.',
    audience: 'VENUE',
    category: 'notification',
    fires: 'A Loyalty commission offer is published, or a venue is added to one',
    waEvent: 'VENUE_COMMISSION_OFFER',
    subject: '{{offer}} for {{venue}}: {{benefit}}',
    footerNote: FOOTER.venue,
    vars: [
      NAME,
      v('venue', 'The venue (or venues) it was given to.', 'Sector 62 Sports Arena'),
      OFFER,
      BENEFIT,
      v('pods', 'How many pods it covers, in words.', 'the next 5 pods at your venue'),
      STARTS,
      ENDS,
      v('link', 'The Venue Studio, on mWeb or in the app.', 'https://mweb.duncit.com/venues/manage'),
      DESCRIPTION,
    ],
    body: {
      copyKey: 'email.venueCommissionOffer',
      nameVar: 'name',
      tone: LIVE,
      calloutLabelKey: 'email.commissionOffer.offer',
      calloutVar: 'offer',
      rows: [{ labelKey: F.venue, valueVar: 'venue' }, ...offerRows],
      ctaKey: 'email.commissionOffer.ctaVenue',
      ctaVar: 'link',
      helpKey: 'email.commissionOffer.help',
    },
  }),
];

/** Their English copy (rule 38) — spread into EMAIL_FALLBACK with the rest of the catalogue's. */
export const COMMISSION_OFFER_EMAIL_FALLBACK: Record<string, string> = {
  'email.hostCommissionOffer.title': 'You have a commission offer',
  'email.hostCommissionOffer.body':
    'Duncit is taking less from your pods, so you keep more of what they earn. The offer is applied on its own when you create a pod.',
  'email.venueCommissionOffer.title': 'Your venue has a commission offer',
  'email.venueCommissionOffer.body':
    'Duncit is taking less on pods booked at your venue. The offer is applied on its own when a host creates a pod there.',
  'email.commissionOffer.offer': 'Your offer',
  'email.commissionOffer.benefit': 'What you get',
  'email.commissionOffer.validOn': 'Valid on',
  'email.commissionOffer.starts': 'Starts',
  'email.commissionOffer.ends': 'Ends',
  'email.commissionOffer.venue': 'Venue',
  'email.commissionOffer.about': 'About this offer',
  'email.commissionOffer.ctaHost': 'Create a pod',
  'email.commissionOffer.ctaVenue': 'Open Venue Studio',
  'email.commissionOffer.help':
    'The offer covers pods created between the two dates above. GST is charged as usual, because it is a tax and not a Duncit charge.',
};
