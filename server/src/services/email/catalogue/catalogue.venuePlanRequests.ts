import { LIVE, callout, closing, detailRows, intro, shell } from './mjml';
import { v, type EmailDef } from './catalogue.types';

/**
 * Venue plans: the confirmation a visitor gets after asking to buy a plan with
 * Contact for purchase on duncit.com/solutions/plans. Seeded on boot and edited
 * in the Communications portal's Email Templates — never a local .mjml. The
 * visitor may have no account, so the audience is PUBLIC. It promises no
 * response time: the venues team calls or writes back when it can.
 */
const K = 'email.venuePlanRequest';

export const VENUE_PLAN_REQUEST_EMAILS: readonly EmailDef[] = [
  {
    slug: 'venue-plan-request-received',
    name: 'Venue Plans: Purchase Request Received',
    description: 'The confirmation a visitor gets after asking to buy a venue plan on duncit.com/solutions/plans.',
    audience: 'PUBLIC',
    category: 'transactional',
    fires: 'A visitor sends the Contact for purchase form on duncit.com/solutions/plans',
    subject: 'We got your request for the {{plan_name}} plan',
    footerNote: `{{t:${K}.footer}}`,
    vars: [
      v('name', 'The name the visitor typed.', 'Asha Verma'),
      v('plan_name', 'The plan they asked about.', 'Smart'),
      v('email', 'The email address they typed.', 'asha@brewlab.in'),
      v('phone', 'The mobile number they typed, with its dial code.', '+91 9876543210'),
      v('description', 'What they wrote about their venue.', 'We run a 40-seat cafe in Lucknow and want QR orders and a POS.'),
    ],
    mjml: shell(
      `${K}.title`,
      [
        intro(`${K}.title`, `${K}.body`, 'name'),
        callout(LIVE, `${K}.plan`, 'plan_name'),
        detailRows([
          { labelKey: `${K}.name`, valueVar: 'name' },
          { labelKey: `${K}.email`, valueVar: 'email' },
          { labelKey: `${K}.phone`, valueVar: 'phone' },
          { labelKey: `${K}.description`, valueVar: 'description' },
        ]),
        closing(`${K}.next`),
      ].join('\n'),
      `${K}.body`
    ),
  },
];

export const VENUE_PLAN_REQUEST_EMAIL_FALLBACK: Record<string, string> = {
  'email.venuePlanRequest.title': 'We got your request',
  'email.venuePlanRequest.body': 'Thank you for your interest in a Duncit venue plan. Here is what you sent us.',
  'email.venuePlanRequest.plan': 'Plan',
  'email.venuePlanRequest.name': 'Name',
  'email.venuePlanRequest.email': 'Email',
  'email.venuePlanRequest.phone': 'Mobile',
  'email.venuePlanRequest.description': 'Your message',
  'email.venuePlanRequest.next': 'Our venues team will call or email you soon to help you get started. You do not need to do anything else.',
  'email.venuePlanRequest.footer': 'You are receiving this because you asked about a Duncit venue plan on duncit.com.',
};
