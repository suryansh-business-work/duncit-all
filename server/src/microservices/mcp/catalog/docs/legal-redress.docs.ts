import type { FieldDocs } from '../field-docs';

/**
 * Complaints and the published legal details, for Duncit and for the pet store.
 * They are two separate desks: legal_* never holds a store complaint and
 * ecomm_store_* never holds a Duncit grievance.
 */

const LEGAL_STAFF = 'Duncit Legal (LEGAL_MANAGER or SUPER_ADMIN).';
const STORE_STAFF = 'Store console (ECOMM_STORE_MANAGER or SUPER_ADMIN).';
const ASK_PERSON = 'Use only the registered details the person gives you; never make one up.';

const ENTITY_INPUT: Record<string, string> = {
  input: 'The published business details. A field left out is cleared.',
  'input.legal_name': `The name it is registered under. Up to 200 characters. ${ASK_PERSON}`,
  'input.entity_type': 'How it is registered: private limited company, LLP, sole proprietorship.',
  'input.registration_no': 'CIN, LLPIN, Udyam or shop registration number, whichever it holds.',
  'input.gstin': 'The 15-character GSTIN. Leave blank while it is not GST registered.',
  'input.registered_address': 'The registered address, in full. Up to 500 characters.',
  'input.business_address': 'Where it works from, only when that is different.',
  'input.support_email': 'The email customers can write to.',
  'input.support_phone': 'The phone number customers can call.',
};

const OFFICER_INPUT: Record<string, string> = {
  input: 'The officer. A field left out is cleared.',
  'input.name': `The officer's real name. ${ASK_PERSON}`,
  'input.designation': 'Their job title, e.g. Grievance Officer.',
  'input.email': 'The email complaints can be sent to.',
  'input.phone': 'The phone number they answer.',
  'input.address': 'Their office address.',
};

const updateInput = (id: string): Record<string, string> => ({
  id,
  input: 'What changes. A field left out stays as it is.',
  'input.status': 'RESOLVED and REJECTED close it and email the decision to the complainant at once.',
  'input.resolution': 'What was decided and why, in words the complainant can read. Required to close it. Up to 5,000 characters.',
});

const TABLE = 'Search, filters, sort and page. Newest first unless sorted.';

export const LEGAL_REDRESS_DOCS: FieldDocs = {
  'QUERY:legalInfo': { summary: 'The company details duncit.com and the apps publish. Blank means Legal has not filled it in.' },
  'MUTATION:saveLegalInfo': { summary: `Publishes the company details on duncit.com and in the apps. ${LEGAL_STAFF}`, args: ENTITY_INPUT },
  'MUTATION:saveGrievanceOfficer': { summary: `Publishes Duncit's Grievance Officer. ${LEGAL_STAFF}`, args: OFFICER_INPUT },
  'MUTATION:saveDarkPatternAudit': {
    summary: `Records Duncit's yearly dark-pattern self-audit; the member apps show its certificate for a year. Only record an audit a person really did. ${LEGAL_STAFF}`,
    args: { input: 'audited_on (yyyy-MM-dd, not in the future) and certified_by (name and designation of who signs it).' },
  },
  'QUERY:grievanceTicketsTable': { summary: `Duncit's grievances (GRV-…). Never holds pet-store complaints. ${LEGAL_STAFF}`, args: { query: TABLE } },
  'QUERY:grievanceTicket': { summary: `One Duncit grievance with its history. ${LEGAL_STAFF}`, args: { id: 'An id from legal_grievance_tickets_table, not the GRV number.' } },
  'QUERY:grievanceStats': { summary: `How many Duncit grievances stand at each status, and how many are past the time limit. ${LEGAL_STAFF}` },
  'MUTATION:updateGrievanceStatus': { summary: `Moves a Duncit grievance along or writes its decision. ${LEGAL_STAFF}`, args: updateInput('An id from legal_grievance_tickets_table.') },
  'QUERY:trackGrievance': {
    summary: 'Where one Duncit grievance stands, for whoever has its number and email.',
    args: { grievance_no: 'The GRV number from the acknowledgement email.', email: 'The email it was raised with.' },
  },
  'QUERY:myGrievances': { summary: "The signed-in person's own Duncit grievances, newest first." },

  'QUERY:storeLegalInfo': { summary: 'The business and Grievance Officer the pet store publishes. Blank means the store has not filled it in.' },
  'MUTATION:storeSaveLegalInfo': { summary: `Publishes the business details on the pet store. ${STORE_STAFF}`, args: ENTITY_INPUT },
  'MUTATION:storeSaveGrievanceOfficer': { summary: `Publishes the pet store's own Grievance Officer. ${STORE_STAFF}`, args: OFFICER_INPUT },
  'MUTATION:storeSaveDarkPatternAudit': {
    summary: `Records the pet store's yearly dark-pattern self-audit; the store shows its certificate for a year. Only record an audit a person really did. ${STORE_STAFF}`,
    args: { input: 'audited_on (yyyy-MM-dd, not in the future) and certified_by (name and designation of who signs it).' },
  },
  'QUERY:storeGrievancesTable': { summary: `Complaints and disputes raised on the pet store (SGR-…). Never holds Duncit's grievances. ${STORE_STAFF}`, args: { query: TABLE } },
  'QUERY:storeGrievance': { summary: `One pet-store complaint with its history. ${STORE_STAFF}`, args: { id: 'An id from ecomm_store_store_grievances_table, not the SGR number.' } },
  'QUERY:storeGrievanceStats': { summary: `How many pet-store complaints stand at each status, and how many are past the time limit. ${STORE_STAFF}` },
  'MUTATION:storeUpdateGrievance': { summary: `Moves a pet-store complaint along or writes its decision. ${STORE_STAFF}`, args: updateInput('An id from ecomm_store_store_grievances_table.') },
  'QUERY:storeTrackGrievance': {
    summary: 'Where one pet-store complaint stands, for whoever has its number and email.',
    args: { grievance_no: 'The SGR number from the acknowledgement email.', email: 'The email it was raised with.' },
  },
  'QUERY:storeMyGrievances': { summary: "The signed-in shopper's own pet-store complaints, newest first." },
  'MUTATION:storeSubmitGrievance': {
    summary: 'Raises a complaint with the pet store as the signed-in person. For a complaint about pods, venues or Duncit itself use legal_submit_grievance.',
    args: {
      input: "The complaint, in the person's own words.",
      'input.category': 'What it is about.',
      'input.order_no': 'The order it is about, when there is one.',
      'input.name': 'Who is complaining.',
      'input.email': 'Where the acknowledgement and the decision are sent.',
      'input.phone': 'A number the store can call.',
      'input.subject': 'One line. Up to 200 characters.',
      'input.description': 'What happened and what they want done. Up to 5,000 characters.',
      'input.captcha_token': 'Not needed for a signed-in person.',
      'input.captcha_answer': 'Not needed for a signed-in person.',
    },
  },
};
