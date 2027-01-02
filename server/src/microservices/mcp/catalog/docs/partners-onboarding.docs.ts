import type { ArgDoc, FieldDocs } from '../field-docs';

/** Host and venue applications, approvals and admin edits, venue slots and slot templates. */

type Args = Record<string, string | ArgDoc>;

/** The same docs under another argument: `step1` + `full_name` → `step1.full_name`. */
const under = (prefix: string, args: Args): Args =>
  Object.fromEntries(Object.entries(args).map(([path, doc]) => [`${prefix}.${path}`, doc]));

const HOST_ID = 'The host record (its id, not the user id): from hosts_hosts_table or hosts_host_by_user.';
const VENUE_ID = 'The venue: an id from venues_venues_table.';
const OWN_VENUE_ID = 'One of your own venues: an id from venues_my_venues.';
const SLOT_ID = 'The slot: an id from venues_venue_slots (your venues) or venues_admin_venue_slots (any venue).';
const TEMPLATE_ID = 'One of your own templates: an id from venues_my_slot_templates.';
const TAGS = 'Replaces the tags shown on the record; blanks are dropped. Left out, the tags stay.';
const RUPEES = 'Whole rupees, 0 to 1,000,000. 0 = free.';
const PRICE = { text: RUPEES, minimum: 0, maximum: 1_000_000 };
const OVERTIME = { text: 'Rupees per hour the pod runs past the slot end, 0 to 100,000. 0 = none.', minimum: 0, maximum: 100_000 };
const WEEKDAY = 'A day of the week: 0 = Sunday … 6 = Saturday.';

const BANK: Args = {
  bank_account: 'Where payouts go. Left out, the saved account stays. Each value is format-checked.',
  'bank_account.payout_method': 'UPI (needs upi_id), or IMPS / NEFT (need account_number and ifsc_code).',
  'bank_account.account_holder_name': 'The name on the bank account.',
  'bank_account.account_number': 'The bank account number, 6 to 18 digits.',
  'bank_account.ifsc_code': 'The branch IFSC, 11 characters such as HDFC0001234.',
  'bank_account.upi_id': 'The UPI id, like name@bank.',
};

const HOST_STEP1: Args = {
  full_name: 'Full name as on the identity documents.',
  email: 'Email the host is written to about the application.',
  phone: 'Mobile number.',
  dob: 'Date of birth (YYYY-MM-DD). The host must be 18 to 100 years old. Left out, it is cleared.',
};
const HOST_STEP2: Args = {
  aadhar_number: 'Aadhaar number.',
  aadhar_image_url: 'Link to the uploaded Aadhaar card image. Omit to leave unchanged.',
  pan_image_url: 'Link to the uploaded PAN card image. Omit to leave unchanged.',
  aadhar_required: 'Whether Aadhaar is collected from this host. Omit to leave unchanged. Prefer another ID document over Aadhaar where the host has one.',
  id_documents: 'Other ID documents collected from this host, as the full list: a kind left out is switched off. Omit to leave unchanged.',
  'id_documents[].kind': 'DRIVING_LICENCE, VOTER_ID, PASSPORT or ELECTRICITY_BILL, each at most once.',
  'id_documents[].number': 'The number as printed (spaces, slashes and dashes are dropped): licence MH0220080012345, Voter ID ABC1234567, passport K1234567, electricity consumer number 6 to 20 letters and digits.',
  'id_documents[].image_url': 'Link to the uploaded scan of the document.',
  pan_required: 'Whether PAN is collected from this host. Omit to leave unchanged.',
  pan_number: 'PAN.',
  passport_photo_url: 'URL of an uploaded passport-size photo.',
};
const HOST_STEP3: Args = {
  police_verification_url: 'URL of the uploaded police verification document.',
  police_verification_required: 'Whether police verification is collected from this host. Omit to leave unchanged.',
  full_address: 'Full postal address.',
  ...BANK,
  tags: 'Tags for the host. Left out, the saved tags stay.',
};

const VENUE_STEP2: Args = {
  documents: 'The whole document list (replaces what is saved). Types come from venues_venue_registration_config doc_types.',
  'documents[].type': 'A doc type from venues_venue_registration_config.',
  'documents[].url': 'URL of the uploaded file. A document with no type or url is dropped.',
  gstin: "The venue's 15-character GSTIN, printed on its food invoices.",
  pan: "The venue's or owner's PAN.",
  tax_profile: "The venue's GST declaration; decides the GST on its new bills. Left out, the stored one is kept. Never guess it: ask the user.",
  'tax_profile.registration':
    'REGISTERED, COMPOSITION (charges its guests no GST) or UNREGISTERED. The first two need the GSTIN; UNREGISTERED needs there to be none.',
  'tax_profile.category': 'RESTAURANT (cafe or restaurant), HOTEL (restaurant or venue inside a hotel) or OTHER.',
  'tax_profile.room_tariff':
    'HOTEL only: the highest room rate in rupees per day of the previous financial year. Required unless it opted in.',
  'tax_profile.specified_premises_opted_in':
    'HOTEL only: true when it declared itself specified premises whatever its room rate.',
};
const VENUE_STEP3: Args = {
  owner_name: "The owner's name.",
  owner_email: "The owner's email: approval, rejection and status emails go here.",
  owner_phone: "The owner's mobile number.",
  owner_dob: "The owner's date of birth (YYYY-MM-DD).",
  owner_address: "The owner's address.",
  ...BANK,
};
const VENUE_STEP1: Args = {
  step1: 'Venue details: name, categories, address, media, food and rentals. Type and capacity left out keep what is saved.',
  'step1.venue_name': 'The venue name members see.',
  'step1.location_id': 'The city: an id from platform_locations_table. Without it, city (and state) must name one.',
  'step1.locality': "The area within the city; required when the city has localities, and must be one of them.",
  'step1.address_line1': 'Street address.',
  'step1.city': 'City name, used to find the location when location_id is left out.',
  'step1.state': 'State.',
  'step1.postal_code': 'PIN code.',
  'step1.tags': TAGS,
};

const SLOT_INPUT: Args = {
  'input.start_at': 'New start, an ISO instant with its offset. Not in the past, not on a venue holiday, within the venue advance window (at most 60 days).',
  'input.end_at': 'New end, an ISO instant: after start_at, at most 60 days later. Must not overlap another slot in the same space.',
  'input.price': PRICE,
  'input.pricing_mode': 'How price is read: FLAT for the whole slot, HOURLY per hour, PER_PAX per guest.',
  'input.overtime_rate': OVERTIME,
  'input.notes': 'A note on the slot, up to 280 characters.',
  'input.block': 'true blocks the slot (not bookable), false opens it again.',
};
const SLOT_UPDATE_SUMMARY =
  'Only the fields sent change. A BOOKED slot (cancel the pod first) or one holding a PENDING request (approve or decline it first) is refused; already-booked pods are never repriced.';

const TEMPLATE_CONFIG: Args = {
  'input.config': 'The weekly pattern the template rolls out.',
  'input.config.weekdays': 'Days it runs; at least one.',
  'input.config.weekdays[]': { text: WEEKDAY, minimum: 0, maximum: 6 },
  'input.config.start_time': 'Daily start, HH:mm 24-hour.',
  'input.config.end_time': 'Daily end, HH:mm 24-hour, after start_time.',
  'input.config.default_price': 'Slot price in whole rupees; outside 0 to 1,000,000 it is clamped. Default 0.',
  'input.config.per_day_price': 'A different price on some days, over default_price.',
  'input.config.per_day_price[].weekday': { text: WEEKDAY, minimum: 0, maximum: 6 },
  'input.config.per_day_price[].price': 'Whole rupees for that day; clamped to 0 to 1,000,000.',
  'input.config.skip_weekly_off': "Skip the venue's weekly off days. Default true.",
  'input.config.skip_holidays': "Skip the venue's holidays. Default true.",
};

/** The server checks the shape and refuses a wrong one on `tan`; no length limit here, since it trims first. */
const BRAND_TAN = "The business's TAN: 4 letters, 5 digits, 1 letter (10 characters), optional. Left out: the stored one is kept; an empty string clears it.";

export const PARTNER_ONBOARDING_DOCS: FieldDocs = {
  'MUTATION:saveEcommBrand': { args: { 'input.tan': BRAND_TAN } },
  'MUTATION:adminUpdateEcommBrand': { args: { 'input.tan': BRAND_TAN } },
  // ── Host application (the signed-in person's own) ──
  'MUTATION:submitHostStep1': {
    summary:
      "Host application step 1 for the signed-in person: saves their personal details, creating their host application if they have none. A REJECTED application goes back to DRAFT. Nothing is sent for review until submitHostFinal.",
    args: { input: 'Personal details.', ...under('input', HOST_STEP1) },
  },
  'MUTATION:submitHostStep2': {
    summary: "Host application step 2 for the signed-in person: saves their identity documents. Refused until step 1 is done.",
    args: { input: 'Identity documents.', ...under('input', HOST_STEP2) },
  },
  'MUTATION:submitHostStep3': {
    summary:
      'Host application step 3 for the signed-in person: police verification, address, payout bank account and tags. Refused until step 2 is done. On an already APPROVED host a changed bank account sends the bank-change alert.',
    args: { input: 'Verification, address and payout details.', ...under('input', HOST_STEP3) },
  },
  'MUTATION:submitHostFinal': {
    summary:
      "Sends the signed-in person's host application for review (status SUBMITTED). Refused until steps 1 to 3 are done. Onboarding then approves or rejects it.",
  },
  'MUTATION:withdrawHostApplication': {
    summary:
      "Takes the signed-in person's host application back to DRAFT and clears the reviewer's note, so it can be edited and sent again. An APPROVED host cannot withdraw.",
  },
  // ── Host review and admin edits ──
  'MUTATION:approveHost': {
    summary:
      'Approves a host: status APPROVED and the HOST role on their account, so they can create pods. On the first approval only, the host gets the welcome by WhatsApp and email. Approving again just updates the note and tags. Super, city and zonal admins and the onboarding desk only.',
    args: { host_doc_id: HOST_ID, notes: 'Reviewer note. Left out, the saved note stays.', tags: TAGS },
  },
  'MUTATION:rejectHost': {
    summary:
      'Rejects a host application (status REJECTED) with a reason. On the change to REJECTED the applicant is told by WhatsApp and email, reason included. It does not remove a HOST role already granted. Super, city and zonal admins and the onboarding desk only.',
    args: { host_doc_id: HOST_ID, notes: 'The reason, required: it is printed in the message to the applicant.' },
  },
  'MUTATION:adminCreateHost': {
    summary:
      'Creates a host application for an existing user who has none (refused if they already have one). Saved as DRAFT, or SUBMITTED for review with submit true; it never approves. No message is sent. Hosts console editors, onboarding and admins.',
    args: {
      target_user_id: 'The account it is for: a user id from users_users_table.',
      step1: 'Personal details.',
      ...under('step1', HOST_STEP1),
      step2: 'Identity documents.',
      ...under('step2', HOST_STEP2),
      step3: 'Verification, address and payout details.',
      ...under('step3', HOST_STEP3),
      submit: 'true sends it for review (SUBMITTED); otherwise it stays DRAFT.',
    },
  },
  'MUTATION:adminUpdateHost': {
    summary:
      "Edits a host's record. Send every step field: name, email, phone, dob, documents and address are overwritten. A status change needs an admin or the onboarding desk; setting APPROVED grants the HOST role but sends no welcome (approveHost does). A bank change here sends no alert.",
    args: {
      host_doc_id: HOST_ID,
      step1: 'Personal details, all of them.',
      ...under('step1', HOST_STEP1),
      step2: 'Identity documents, all of them.',
      ...under('step2', HOST_STEP2),
      step3: 'Verification, address and payout details.',
      ...under('step3', HOST_STEP3),
      status: 'Optional new review status. Only admins and the onboarding desk may send it.',
      categories: 'When sent, replaces the Super → Category → Sub triples the host may create pods in (from pods_category_tree). Left out, they stay.',
      'categories[].super_category_id': 'Super category id.',
      'categories[].category_id': 'Category id, under the super category.',
      'categories[].sub_category_id': 'Sub category id, under the category. A repeated sub category is dropped.',
    },
  },
  'MUTATION:setHostActive': {
    summary:
      "Switches a host on or off. Off: they can no longer create pods and drop off public discovery; their existing pods are not cancelled or changed. On a real change the host is emailed and sent a WhatsApp. Super, city and zonal admins and the onboarding desk only.",
    args: { host_doc_id: HOST_ID, active: 'true switches the host on, false off.' },
  },
  // ── Venue application (the signed-in owner's own) ──
  'MUTATION:submitVenueStep2': {
    summary:
      "Venue application step 2 for the signed-in owner: replaces the venue's documents and saves its GSTIN and PAN. Only a DRAFT or REJECTED venue of yours; refused until step 1 is done.",
    args: {
      venue_id: 'Which of your DRAFT or REJECTED venues (from venues_my_venues). Left out: your open draft, created if you have none.',
      input: 'Documents and tax ids.',
      ...under('input', VENUE_STEP2),
    },
  },
  'MUTATION:submitVenueStep3': {
    summary:
      "Venue application step 3 for the signed-in owner: owner contact details and the payout bank account. Only a DRAFT or REJECTED venue of yours; refused until step 2 is done.",
    args: {
      venue_id: 'Which of your DRAFT or REJECTED venues (from venues_my_venues). Left out: your open draft.',
      input: 'Owner and payout details.',
      ...under('input', VENUE_STEP3),
    },
  },
  'MUTATION:submitVenueFinal': {
    summary:
      "Sends the signed-in owner's venue application for review (status SUBMITTED). Refused until steps 1 to 3 are done. Onboarding then approves or rejects it.",
    args: { venue_id: 'Which of your DRAFT or REJECTED venues (from venues_my_venues). Left out: your open draft.' },
  },
  // ── Venue review and admin edits ──
  'MUTATION:approveVenue': {
    summary:
      'Approves a venue: status APPROVED, so it is listed and bookable, and the VENUE_OWNER role on its owner. On the first approval only, the owner gets the welcome and a venue-live message by WhatsApp and email. Refused with the missing fields named while the venue has no city, category, venue type or capacity (Venue.setup_progress shows them). Approving again just updates the note and tags. Super, city and zonal admins and the onboarding desk only.',
    args: { venue_doc_id: VENUE_ID, notes: 'Reviewer note. Left out, the saved note stays.', tags: TAGS },
  },
  'MUTATION:rejectVenue': {
    summary:
      'Rejects a venue (status REJECTED); the owner can edit and resubmit it. On the change to REJECTED, with a reason, the owner is told by WhatsApp and email. The owner role is not removed. Super, city and zonal admins and the onboarding desk only.',
    args: { venue_doc_id: VENUE_ID, notes: 'The reason, shown to the owner. A blank one sends no message.' },
  },
  'MUTATION:adminCreateVenue': {
    summary:
      'Registers a NEW venue for an owner (a person may own several; none is overwritten). Saved as DRAFT, or SUBMITTED for review with submit true; it never approves. No message is sent. Venues console editors, onboarding and admins.',
    args: {
      owner_user_id: "The owner's account: a user id from users_users_table.",
      ...VENUE_STEP1,
      step2: 'Documents and tax ids.',
      ...under('step2', VENUE_STEP2),
      step3: 'Owner and payout details.',
      ...under('step3', VENUE_STEP3),
      submit: 'true sends it for review (SUBMITTED); otherwise it stays DRAFT.',
    },
  },
  'MUTATION:adminUpdateVenue': {
    summary:
      "Edits any venue's record at any status. Documents and owner details are replaced (owner_dob left out is cleared); a blank GSTIN clears it. A status change needs an admin or the onboarding desk; APPROVED grants the owner role but sends no welcome (approveVenue does), and is refused on the same missing fields. A bank change here sends no alert.",
    args: {
      venue_doc_id: VENUE_ID,
      ...VENUE_STEP1,
      step2: 'Documents and tax ids; documents replace the saved list.',
      ...under('step2', VENUE_STEP2),
      step3: 'Owner and payout details.',
      ...under('step3', VENUE_STEP3),
      status: 'Optional new review status. Only admins and the onboarding desk may send it.',
    },
  },
  'MUTATION:setVenueActive': {
    summary:
      'Switches a venue on or off. Off: it drops off public lists, its public page and food ordering; pods already booked there are not cancelled or changed. On a real change the owner is emailed and sent a WhatsApp. Super, city and zonal admins and the onboarding desk only.',
    args: { venue_doc_id: VENUE_ID, active: 'true switches the venue on, false off.' },
  },
  'MUTATION:setVenueDeductions': {
    summary:
      "Sets a venue's two deduction overrides. venue_commission_pct is the % Duncit keeps of the venue's slot price when a pod settles: the venue receives the rest. 0 = use Finance's default. Settled pods keep their frozen figures; pods settled later use the new %. Admins, onboarding and Finance only.",
    args: {
      venue_doc_id: VENUE_ID,
      venue_share_pct: { text: "The venue's share %, 0 to 100 (0 = Finance's default). Stored on the venue; settlement does not use it.", minimum: 0, maximum: 100 },
      venue_commission_pct: { text: "Duncit's commission % on the venue's slot price, 0 to 100. 0 = Finance's default.", minimum: 0, maximum: 100 },
    },
  },
  // ── Venue slots ──
  'MUTATION:createVenueSlots': {
    summary:
      'Adds bookable time slots to one of your own venues. Each slot must be in the future, inside the venue advance window (at most 60 days), not on a venue holiday, and at most 60 days long. Overlaps in the same space follow on_conflict (default FAIL: nothing is created).',
    args: {
      input: 'The venue and its new slots.',
      'input.venue_id': OWN_VENUE_ID,
      'input.slots': 'The new slots; at least one. Two of them may not overlap in the same space.',
      'input.slots[].start_at': 'Start, an ISO instant with its offset.',
      'input.slots[].end_at': 'End, an ISO instant after start_at.',
      'input.slots[].whole_day': 'Show it as a whole-day booking instead of clock times. Default false.',
      'input.slots[].price': PRICE,
      'input.slots[].pricing_mode': 'How price is read: FLAT (default) for the whole slot, HOURLY per hour, PER_PAX per guest.',
      'input.slots[].overtime_rate': OVERTIME,
      'input.slots[].notes': 'A note on the slot, up to 280 characters.',
      'input.slots[].space_label': "The space it is for (a capacity item's label); empty = the whole venue. Different spaces may share a time.",
      'input.slots[].capacity': { text: 'Guests it holds, 0 to 100,000. 0 = unset.', minimum: 0, maximum: 100_000 },
      'input.on_conflict': 'FAIL (default) refuses all; SKIP drops the colliding new slots; REPLACE deletes the colliding open slots, but never a BOOKED or PENDING one.',
    },
  },
  'MUTATION:updateVenueSlot': {
    summary: `Edits one slot of your own venue. ${SLOT_UPDATE_SUMMARY}`,
    args: { slot_id: SLOT_ID, input: 'What to change.', ...SLOT_INPUT },
  },
  'MUTATION:deleteVenueSlot': {
    summary:
      'Deletes one slot of your own venue for good. A BOOKED slot (cancel the pod first) or one holding a PENDING request (approve or decline it first) is refused, so no pod loses its slot.',
    args: { slot_id: SLOT_ID },
  },
  'MUTATION:bulkUpdateVenueSlots': {
    summary:
      "Changes many open (AVAILABLE or BLOCKED) future slots of your own venue at once: price, blocked, or times. BOOKED and PENDING slots are never touched. A slot whose moved time would break the rules or overlap another is skipped; the answer counts matched, affected and skipped. Up to 2000 slots.",
    args: {
      input: 'Which slots, and what to change; send at least one change.',
      'input.venue_id': OWN_VENUE_ID,
      'input.from': 'Slots starting from this ISO instant. Default: now (past slots are never touched).',
      'input.to': 'Slots starting up to this ISO instant. Left out: no end.',
      'input.weekdays': 'Only slots starting on these days. Left out: every day.',
      'input.weekdays[]': WEEKDAY,
      'input.set_price': PRICE,
      'input.block': 'true blocks the slots, false opens them.',
      'input.shift_minutes': 'Move each slot by this many minutes (negative = earlier).',
      'input.set_duration_minutes': 'Make each slot this many minutes long, from its (shifted) start.',
    },
  },
  'MUTATION:adminUpdateVenueSlot': {
    summary: `Edits one slot of any venue, for the onboarding desk and super admins. ${SLOT_UPDATE_SUMMARY}`,
    args: { slot_id: SLOT_ID, input: 'What to change.', ...SLOT_INPUT },
  },
  'MUTATION:adminDeleteVenueSlot': {
    summary:
      'Deletes one slot of any venue for good, for the onboarding desk and super admins. A BOOKED slot or one holding a PENDING request is refused, so no pod loses its slot.',
    args: { slot_id: SLOT_ID },
  },
  // ── Slot templates ──
  'MUTATION:createSlotTemplate': {
    summary:
      "Saves a weekly slot pattern for the signed-in venue owner. It creates no slots itself: auto-extend rolls a venue's chosen template (or the owner's default) forward into slots. is_default true makes it the owner's only default.",
    args: {
      input: 'The template.',
      'input.venue_id': 'The venue it is filed under (from venues_my_venues), for listing. Left out: none.',
      'input.name': 'Its name, required, up to 120 characters.',
      'input.description': 'Up to 500 characters.',
      'input.category': 'A free label, up to 80 characters.',
      'input.visibility': 'PUBLIC or PRIVATE (default; anything else is PRIVATE).',
      'input.is_default': "true makes it the owner's default, unsetting the previous one.",
      ...TEMPLATE_CONFIG,
    },
  },
  'MUTATION:deleteSlotTemplate': {
    summary:
      'Deletes one of your slot templates for good. Slots it already made stay. A venue whose auto-extend named it falls back to your default template, or stops extending when there is none.',
    args: { id: TEMPLATE_ID },
  },
  'MUTATION:setDefaultSlotTemplate': {
    summary:
      "Makes one of your slot templates your default (the previous default is unset). Auto-extend uses it for every venue of yours that names no template of its own.",
    args: { id: TEMPLATE_ID },
  },
};
