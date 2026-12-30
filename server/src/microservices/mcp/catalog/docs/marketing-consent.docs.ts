import type { FieldDocs } from '../field-docs';

/** A person's own yes or no to marketing, and the Marketing team's record of one given somewhere else. */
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
  'QUERY:addressConsent': {
    summary:
      'Marketing: whether one email address or WhatsApp number has said yes to marketing, whether it asked to stop, and the history with the proof of each answer. Only "agreed" means yes: an empty history is not a yes.',
    args: {
      channel: 'EMAIL or WHATSAPP.',
      address: 'The email address, or the WhatsApp number with its country code.',
    },
  },
  'MUTATION:recordAddressConsent': {
    summary:
      'Marketing: record a yes or no that a person gave the team somewhere else (a form, an event, a call, a chat). Never record one the user did not tell you about, and never invent the proof. A yes is refused when the person asked to stop or the CRM says not to campaign to them.',
    args: {
      input: 'Who answered, what they said and how the team knows.',
      'input.channel': 'EMAIL or WHATSAPP.',
      'input.address': 'The email address, or the WhatsApp number with its country code.',
      'input.agreed': 'true for a yes to marketing, false for a no.',
      'input.proof_source': 'Where the answer was given.',
      'input.proof': 'What shows it: where and when they said it, in 10 to 500 characters, as the user told you.',
    },
  },
};
