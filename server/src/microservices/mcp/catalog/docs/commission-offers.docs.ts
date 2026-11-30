import { OFFER_MEMBER_TABLE, OFFER_TABLE, OFFER_USAGE_TABLE } from '@modules/engagement/commissionOffer/commissionOffer.tables';
import { OFFER_LIMITS } from '@modules/engagement/commissionOffer/commissionOffer.validator';
import type { ArgDoc, FieldDocs } from '../field-docs';
import { tableText } from './table-text';

/** Loyalty › Commission Offers, and a host's or a venue's own offers. */

const OFFER_ID = 'The campaign: an id from loyalty_commission_offers_table.';
const MEMBER_ID = 'One row of loyalty_commission_offer_members_table (its id), not a user or venue id.';

const OFFER_INPUT: Record<string, string | ArgDoc> = {
  input: 'The whole campaign. Send every field: one left out is not kept from before.',
  'input.name': { text: 'The name hosts and venues read. Between 3 and 80 characters.', minLength: OFFER_LIMITS.nameMin, maxLength: OFFER_LIMITS.nameMax },
  'input.description': { text: 'Why they are given it, as they read it in the email. At most 600 characters.', maxLength: OFFER_LIMITS.descriptionMax },
  'input.discount_pct': {
    text: 'A whole percent off every charge in components. 100 = Duncit takes none of them.',
    minimum: OFFER_LIMITS.discountMin,
    maximum: OFFER_LIMITS.discountMax,
  },
  'input.components': 'Which Duncit charges it lowers; at least one. GST is never lowered.',
  'input.pods_per_member': {
    text: 'How many pods each host or venue may use it on.',
    minimum: OFFER_LIMITS.podsMin,
    maximum: OFFER_LIMITS.podsMax,
  },
  'input.starts_at': 'When it starts, as an ISO instant with its offset (2026-12-01T00:00:00+05:30). A pod CREATED from then on uses it.',
  'input.ends_at': 'When it ends, as an ISO instant with its offset: after starts_at, still to come, at most 366 days later.',
  'input.notify_email': 'Email the members when it is published. On unless false.',
  'input.notify_whatsapp': 'WhatsApp the members when it is published. On unless false.',
};

const ADD_INPUT: Record<string, string> = {
  input: 'Who to add. At least one list must name somebody; everybody named counts once.',
  'input.host_user_ids': 'Hosts: each a user id from loyalty_commission_offer_candidates with kind HOST.',
  'input.venue_ids': 'Venues: each an id from loyalty_commission_offer_candidates with kind VENUE. Their owner is told.',
  'input.groups': 'Ready-made groups, as they stand right now. Sizes are in loyalty_commission_offer_groups.',
  'input.audience_list_ids': "Marketing's saved In-App lists (ids from loyalty_commission_offer_groups): their hosts, and the venues their members own.",
};

export const COMMISSION_OFFER_DOCS: FieldDocs = {
  'QUERY:myCommissionOffers': {
    summary:
      'The commission offers the signed-in host or venue owner can still use, running or about to start: what Duncit does not charge, on how many pods and until when. The next pod they create (or that is created at their venue) uses them on its own.',
  },
  'QUERY:commissionOffersTable': {
    summary: 'Loyalty: the commission offer campaigns, each with its state, discount, dates, how many hold and used it, and what Duncit has not earned on it.',
    args: { query: tableText(OFFER_TABLE, 'name and description') },
  },
  'QUERY:commissionOffer': { summary: 'Loyalty: one commission offer campaign, with how many hold and used it and what it has cost Duncit.', args: { id: OFFER_ID } },
  'QUERY:commissionOfferMembersTable': {
    summary: 'Loyalty: the hosts and venues a campaign was given to: pods used of the limit, and how their email, WhatsApp and in-app message went, with the reason of a failure.',
    args: { offer_id: OFFER_ID, query: tableText(OFFER_MEMBER_TABLE, "the person's name, email or phone, and the venue's name") },
  },
  'QUERY:commissionOfferUsagesTable': {
    summary: 'Loyalty: the pods that used an offer, and once settled what the host and venue earned and Duncit did not. Money is zero until a pod settles.',
    args: {
      offer_id: 'Only this campaign; leave it out for every campaign.',
      query: tableText(OFFER_USAGE_TABLE, "the pod's title, the person's name and the venue's name"),
    },
  },
  'QUERY:commissionOfferCandidates': {
    summary: 'Loyalty: up to 20 approved hosts (or open venues) that can be added to a campaign, by name, email, phone or city. A host switched off and a venue not approved are never listed.',
    args: {
      kind: 'HOST for hosts, VENUE for venues.',
      term: 'At least 2 characters: a name, email or phone of a host; a name, number, owner or city of a venue.',
      offer_id: 'With it, already_added says who is on that campaign.',
    },
  },
  'QUERY:commissionOfferGroups': {
    summary: "Loyalty: how many are in each ready-made group (all, new and existing hosts, all venues) and in each of Marketing's saved In-App audience lists.",
  },
  'QUERY:commissionOfferStats': {
    summary:
      'Loyalty dashboard: who was given an offer, who used it, who hosted free, what the settled pods earned and what Duncit did not earn, message totals, month by month, and the top campaigns and members.',
    args: {
      offer_id: 'Only this campaign; leave it out for every campaign.',
      months: 'How many months the monthly series covers, 1 to 36. Default 12. Totals are always all-time.',
    },
  },
  'MUTATION:createCommissionOffer': {
    summary: 'Loyalty: save a new commission offer campaign as a draft. Nobody is told, and no pod uses it, until it is published.',
    args: OFFER_INPUT,
  },
  'MUTATION:updateCommissionOffer': {
    summary:
      'Loyalty: edit a campaign. A draft changes freely; once published the discount, charges and start are fixed and the pods per member can only be raised; an ended one cannot be edited. Pods already created with it keep what they had.',
    args: { id: OFFER_ID, ...OFFER_INPUT },
  },
  'MUTATION:setCommissionOfferStatus': {
    summary:
      'Loyalty: publish (ACTIVE), pause, resume (ACTIVE) or end a campaign. Publishing emails, WhatsApps and notifies every member at once and cannot be unsent. Pods already created with it keep it whatever the status.',
    args: { id: OFFER_ID, status: 'ACTIVE publishes or resumes, PAUSED stops new pods using it, ENDED stops it for good. A draft can only go to ACTIVE; DRAFT is never set.' },
  },
  'MUTATION:deleteCommissionOffer': { args: { id: 'A campaign that is still a draft. A published one is ended instead (loyalty_set_commission_offer_status).' } },
  'QUERY:commissionOfferAddPreview': {
    summary:
      'Loyalty: who adding these hosts, venues, groups or lists would reach, without adding anybody: how many match, are on the campaign already, would be new, and whether the new ones would be emailed and messaged at once. Call it before loyalty_add_commission_offer_members and tell the user the numbers.',
    args: { id: OFFER_ID, ...ADD_INPUT },
  },
  'MUTATION:addCommissionOfferMembers': {
    summary:
      'Loyalty: give a campaign to more hosts and venues, at any time until it ends. Answers how many approved hosts and venues matched and how many were new. On a published campaign the new ones are emailed and messaged at once.',
    args: { id: OFFER_ID, ...ADD_INPUT },
  },
  'MUTATION:removeCommissionOfferMember': { args: { member_id: MEMBER_ID } },
  'MUTATION:resendCommissionOfferMessages': {
    summary: 'Loyalty: send a member of a published campaign whichever of its email, WhatsApp and in-app message has not reached them. One already delivered is never sent again.',
    args: { member_id: MEMBER_ID },
  },
};
