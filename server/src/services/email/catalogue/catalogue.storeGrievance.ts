import { CALM, LIVE, STOPPED, type Tone } from './mjml';
import { FIELD, FOOTER, LABEL } from './catalogue.copy';
import { defineEmail, v, type EmailDef, type EmailVar } from './catalogue.types';

/**
 * The pet store's answers to a complaint raised at ecomm.duncit.com. Its own
 * templates, so nothing the store writes can be mistaken for Duncit's Legal
 * team, and changing one never changes the other.
 */

const NAME = v('name', 'The shopper.', 'Aarav Sharma');
const NUMBER = v('grievance_no', 'The complaint number to quote in any follow-up.', 'SGR-000042');
const SUBJECT = v('subject', 'What the complaint is about.', 'Wrong size delivered');
const RESOLUTION = v('resolution', 'What the store decided, and why.', 'A replacement was sent on 14 Sep.');

interface StoreStep {
  status: 'received' | 'in-review' | 'resolved' | 'rejected';
  name: string;
  copyKey: string;
  subject: string;
  tone: Tone;
  fires: string;
  vars: readonly EmailVar[];
  rows: readonly { labelKey: string; valueVar: string }[];
}

const SUBJECT_ROW = { labelKey: FIELD.subject, valueVar: 'subject' };
const RESOLUTION_ROW = { labelKey: FIELD.resolution, valueVar: 'resolution' };

const STEPS: readonly StoreStep[] = [
  {
    status: 'received',
    name: 'Pet Store — Complaint Received',
    copyKey: 'email.storeGrievanceReceived',
    subject: 'We have your complaint — {{grievance_no}}',
    tone: CALM,
    fires: 'A complaint is raised on the pet store',
    vars: [
      NAME,
      NUMBER,
      v('order_no', 'The order it is about, or a dash.', 'ord_m2x8k1c4f3a91b2'),
      SUBJECT,
      v('description', 'What the shopper told the store: their copy of the complaint.', 'I ordered 3 kg and got 1 kg.'),
      v('officer_block', 'The store’s Grievance Officer and how to reach them.', 'Priya Menon · store@example.com'),
    ],
    rows: [
      { labelKey: FIELD.orderNo, valueVar: 'order_no' },
      SUBJECT_ROW,
      { labelKey: FIELD.details, valueVar: 'description' },
      { labelKey: 'email.grievance.officerLabel', valueVar: 'officer_block' },
    ],
  },
  {
    status: 'in-review',
    name: 'Pet Store — Complaint In Review',
    copyKey: 'email.storeGrievanceInReview',
    subject: 'We are looking into your complaint — {{grievance_no}}',
    tone: CALM,
    fires: 'The store moves a complaint to In review',
    vars: [NAME, NUMBER, SUBJECT, RESOLUTION],
    rows: [SUBJECT_ROW],
  },
  {
    status: 'resolved',
    name: 'Pet Store — Complaint Resolved',
    copyKey: 'email.storeGrievanceResolved',
    subject: 'Your complaint is resolved — {{grievance_no}}',
    tone: LIVE,
    fires: 'The store resolves a complaint',
    vars: [NAME, NUMBER, SUBJECT, RESOLUTION],
    rows: [SUBJECT_ROW, RESOLUTION_ROW],
  },
  {
    status: 'rejected',
    name: 'Pet Store — Complaint Closed Without Action',
    copyKey: 'email.storeGrievanceRejected',
    subject: 'About your complaint — {{grievance_no}}',
    tone: STOPPED,
    fires: 'The store closes a complaint without action',
    vars: [NAME, NUMBER, SUBJECT, RESOLUTION],
    rows: [SUBJECT_ROW, RESOLUTION_ROW],
  },
];

export const STORE_GRIEVANCE_EMAILS: readonly EmailDef[] = STEPS.map((step) =>
  defineEmail({
    slug: `store-grievance-${step.status}`,
    name: step.name,
    description: 'The shopper who raised a complaint with the pet store. Sent by the store, not by Duncit Legal.',
    audience: 'PUBLIC',
    category: 'legal',
    fires: step.fires,
    subject: step.subject,
    footerNote: FOOTER.storeGrievance,
    vars: [...step.vars],
    body: {
      copyKey: step.copyKey,
      nameVar: 'name',
      tone: step.tone,
      calloutLabelKey: LABEL.storeGrievance,
      calloutVar: 'grievance_no',
      rows: [...step.rows],
      helpKey: 'email.storeGrievance.footer',
    },
  })
);
