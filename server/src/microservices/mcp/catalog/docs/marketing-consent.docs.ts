import type { FieldDocs } from '../field-docs';

/** The signed-in person's own yes or no to marketing. No tool here can answer for somebody else. */
export const MARKETING_CONSENT_DOCS: FieldDocs = {
  'QUERY:myMarketingConsents': {
    summary:
      'Where the signed-in person stands on marketing by email, WhatsApp and push. "enabled" without "agreed" means it was on before they were asked: report it, never call it a yes.',
  },
  'MUTATION:setMyMarketingConsent': {
    summary: 'Records the signed-in person’s own yes or no to marketing on one channel, with the words they agreed to. Booking updates are not affected.',
    args: {
      channel: 'EMAIL, WHATSAPP or PUSH.',
      agreed: 'true only when the person said yes in this conversation; false stops marketing on that channel.',
    },
  },
};
