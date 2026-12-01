import { AUDIENCE_CONTACTS_TABLE } from '@modules/crm/marketing/contactMap/audienceContact.service';
import type { FieldDocs } from '../field-docs';
import { tableText } from './table-text';

/** Marketing › Audiences: the contacts the mapping found for the people of a saved list. */

const LIST_ID = 'The saved audience: an id from marketing_audience_lists_table.';

export const AUDIENCE_CONTACT_DOCS: FieldDocs = {
  'QUERY:audienceContactMap': {
    summary:
      'What the contact mapping found for a saved audience: people who lacked an email address, a WhatsApp number, an Instagram or a Duncit account and have one in another record with the same number, email or Instagram. Says how many are new. Campaigns to the list use what was found.',
    args: { list_id: LIST_ID },
  },
  'QUERY:audienceContactsTable': {
    summary: 'Each contact the mapping found for a saved audience, what it matched on and in which record. Masked for a seat that may not read the CRM; never guess the rest.',
    args: { list_id: LIST_ID, query: tableText(AUDIENCE_CONTACTS_TABLE, 'name') },
  },
  'MUTATION:refreshAudienceContacts': { summary: 'Look up everybody in a saved audience again, now. No account and no lead is changed.', args: { list_id: LIST_ID } },
  'MUTATION:markAudienceContactsSeen': { summary: 'Say that the user has read what the mapping newly found for a saved audience. Only when they have.', args: { list_id: LIST_ID } },
};
