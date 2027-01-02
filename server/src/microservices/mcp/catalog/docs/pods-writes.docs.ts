import { MAX_CO_HOSTS, MIN_CO_HOSTS, MIN_PAX_CEILING, MIN_PAX_FLOOR } from '@modules/pods/category/category.model';
import { POD_AMOUNT_MAX, POD_AMOUNT_MIN } from '@modules/pods/pod/pod.validation';
import type { ArgDoc, FieldDocs } from '../field-docs';
import { hostVenueArgs } from './host-venue.docs';

/** Pods, pod ideas, drafts, plans, categories, interviews, tickets and referrals: the writes. */

const POD_ID = 'The pod: an id from pods_pods_table (staff) or pods_my_host_pods_table (its host).';
const IDEA_ID = 'The pod idea: an id from pods_pod_ideas_table.';
const CATEGORY_ID = 'The category: an id from pods_categories.';
const INTERVIEW_ID = 'The interview request: an id from pods_interviews.';
const PLAN_ID = 'The pod plan: an id from pods_pod_plans_table.';
const DRAFT_ID = "One of the caller's own drafts: an id from pods_my_pod_drafts.";

const MEDIA: Record<string, string> = {
  'pod_images_and_videos[].url': 'An https URL of a photo or video already uploaded (uploads_upload_file).',
  'pod_images_and_videos[].type': 'IMAGE or VIDEO; left out means IMAGE.',
};

const RETIRED_TIERS: Record<string, string> = {
  'ticket_discount_tiers[].min_tickets': 'Retired: ignored.',
  'ticket_discount_tiers[].discount_pct': 'Retired: ignored.',
};

const prefixed = (prefix: string, docs: Record<string, string | ArgDoc>): Record<string, string | ArgDoc> =>
  Object.fromEntries(Object.entries(docs).map(([path, doc]) => [`${prefix}${path}`, doc]));

/** Fields CreatePodInput and UpdatePodInput share, by path under `input.`. */
const POD_FIELDS: Record<string, string | ArgDoc> = {
  pod_title: 'The title members see. Screened by the content rules.',
  location_id: 'A location id from platform_locations_table. Normally taken from the venue; give it only for a physical pod without a venue.',
  venue_id: 'The venue: an id from venues_venues_table. A picked slot or offer sets it from the venue it belongs to.',
  venue_slot_id:
    "A slot id from venues_venue_available_slots for that venue. The slot's start and end become the pod's dates. Another partner's slot waits for the venue's yes (pod offline until then); a slot already on the venue is booked at once.",
  'venue_offer.start_at': 'Start of the window asked of the venue, ISO with offset (2026-12-20T18:00:00+05:30).',
  'venue_offer.end_at': 'End of the window, ISO with offset, after start_at.',
  'venue_offer.space_label': "The venue's space to ask for, by its label; left out for the venue's default.",
  'venue_offer.pets': 'True when guests bring pets.',
  'venue_offer.model': 'How the rate is counted.',
  'venue_offer.free_justification.reason': 'Why the venue is asked for nothing.',
  'venue_offer.free_justification.accepted': "Must be true: the host accepts Duncit's free policy.",
  'venue_booking.start_at': 'Retired with venue_booking.',
  'venue_booking.end_at': 'Retired with venue_booking.',
  'venue_booking.pax': 'Retired with venue_booking.',
  'venue_booking.pets': 'Retired with venue_booking.',
  'venue_booking.space_label': 'Retired with venue_booking.',
  club_id: 'The club the pod belongs to: an id from clubs_clubs_table. Its sub-category sets the fewest spots, the co-host cap and which products fit.',
  zone_name: 'Zone label. Normally taken from the venue.',
  pod_mode: 'PHYSICAL (default) or VIRTUAL. A virtual pod needs meeting_url and an end time, and books no venue.',
  meeting_platform: 'Virtual pods: the platform name shown to members (ZOOM, GOOGLE_MEET, TEAMS or another).',
  meeting_url: 'Virtual pods: the meeting link, a valid http(s) URL. Required for VIRTUAL.',
  meeting_notes: 'Virtual pods: joining notes for members.',
  pod_hashtag: 'Hashtags, without #. Screened by the content rules.',
  'pod_hashtag[]': 'One hashtag.',
  pod_images_and_videos: 'Photos and videos of the pod. At least one IMAGE is required.',
  ...MEDIA,
  reel_url: 'An https URL of an uploaded reel video for the Explore feed; blank clears it.',
  pod_attendees: 'User ids added as attendees without booking. The hosts are always added.',
  'pod_attendees[]': 'A user id from users_users_table.',
  pod_description: 'What happens at the pod. Screened by the content rules.',
  pod_date_time:
    'Start, as an ISO instant with offset (2026-12-20T18:00:00+05:30). Must be in the future. Replaced by the slot or offer window when one is given.',
  pod_end_date_time: 'End, ISO with offset, after the start. Required for a VIRTUAL pod; a physical pod takes it from its slot.',
  pod_type: 'PAID or FREE. FREE needs pod_amount 0.',
  free_justification: 'Why the pod is free, when pod_type is FREE. Staff may leave it out.',
  'free_justification.reason': 'Why it is free.',
  'free_justification.accepted': "Must be true: the host accepts Duncit's free policy.",
  pod_amount: {
    text: 'Ticket price per spot in whole rupees, GST included. 0 for FREE. A paid pod must cover the venue cost and leave the host a positive payout, or it is refused.',
    minimum: POD_AMOUNT_MIN,
    maximum: POD_AMOUNT_MAX,
  },
  pod_occurrence: 'How often it repeats. ONE_TIME by default.',
  no_of_spots:
    "How many people can book. At least the club sub-category's min_pax, and never more than the booked space holds.",
  pod_info: 'Extra information shown on the pod. Screened by the content rules.',
  what_this_pod_offers: 'What members get, one point each.',
  'what_this_pod_offers[]': 'One point.',
  available_perks: 'Perks, one each.',
  'available_perks[]': 'One perk.',
  payment_terms: 'Payment terms text shown to members.',
  place_charges: "Venue charges listed for members' information.",
  'place_charges[].label': 'What the charge is for.',
  'place_charges[].amount': 'Amount in rupees.',
  'place_charges[].note': 'Optional note.',
  'place_charges[].is_mandatory':
    'True when every guest must pay it at the venue, false when it is paid only if used. Ask the host; leave it out when they have not said.',
  products_enabled: 'Attach store products to the pod. Without it product_requests is ignored.',
  product_requests: "Products reserved for the pod: each must be active and of the club's category. Stock is held until the pod is cancelled.",
  'product_requests[].product_id': "An active inventory product id that matches the club's category.",
  'product_requests[].quantity': 'Units to reserve; 0 drops the line.',
  ...RETIRED_TIERS,
  smart_incentive_pct: "Whole percent, 1 up to Loyalty's maximum. Needed when smart_incentive_enabled is true.",
  is_active: 'Show the pod to members. A pod waiting for a venue to answer stays offline whatever is sent.',
};

const CREATE_INPUT: Record<string, string | ArgDoc> = {
  input: 'The new pod.',
  'input.pod_id': 'A wanted URL slug; left out, one is made from the title. A taken slug gets a suffix.',
  'input.pod_hosts_id': 'The hosts, at least one. The first is the main host whose payout is checked.',
  'input.pod_hosts_id[]': 'A host user id from hosts_hosts_table.',
  'input.co_host_user_ids[]': 'A user id from pods_co_host_candidates. Invited as PENDING; they co-host only after accepting.',
  'input.venue_offer': "An offer to book a venue window instead of a slot. The server prices it; another partner's venue then accepts, declines or counters, and the pod stays offline until it accepts.",
  'input.partner_request_id': 'The Pod Request whose confirmed slot this pod books. Only on pods_create_partner_pod; ignored by pods_create_pod.',
  ...hostVenueArgs('input.host_venue', 'Only for a host creating their own pod (pods_create_partner_pod or a draft published as one); refused otherwise. An external venue, one Duncit has not onboarded: send no venue_id, slot or offer.'),
  ...prefixed('input.', POD_FIELDS),
};

const UPDATE_INPUT: Record<string, string | ArgDoc> = {
  input: 'Only the fields to change; a field left out keeps its value.',
  'input.pod_hosts_id': 'Replaces the hosts.',
  'input.pod_hosts_id[]': 'A host user id from hosts_hosts_table.',
  ...prefixed('input.', POD_FIELDS),
  'input.smart_incentive_enabled': 'Offer a Smart Incentive. Leave out both incentive fields to keep it as it is.',
  'input.smart_incentive_pct': "Whole percent, 1 up to Loyalty's maximum. An incentive a member already unlocked keeps its percent.",
};

const HOST_INPUT: Record<string, string | ArgDoc> = {
  input: 'Every field the host may change. Send the title, description and media each time.',
  'input.pod_title': 'The title, at least 3 characters once trimmed. Screened by the content rules.',
  'input.pod_description': 'The description, not blank. Screened by the content rules.',
  'input.pod_images_and_videos': 'The whole gallery as it should be; at least one IMAGE.',
  ...prefixed('input.', MEDIA),
  'input.reel_url': 'An https URL of an uploaded reel video; blank clears it, left out keeps it.',
  ...prefixed('input.', RETIRED_TIERS),
  'input.smart_incentive_pct': "Whole percent, 1 up to Loyalty's maximum. An incentive a member already unlocked keeps its percent.",
};

const IDEA_TEXT = {
  title: 'The idea in a line. Not blank.',
  description: 'What the pod would be. Not blank.',
};

const CATEGORY_FIELDS: Record<string, string | ArgDoc> = {
  name: 'Its name. The slug is made from it and must be unique among its siblings.',
  icon: 'Light-mode icon: an image URL, an emoji or an icon name.',
  line_icon_url: 'Deprecated: use icon and icon_dark. An https image URL, or blank.',
  description: 'Short description.',
  media: 'Photos and videos of the category.',
  'media[].url': 'URL of an uploaded photo or video.',
  'media[].type': 'IMAGE or VIDEO; left out means IMAGE.',
  sort_order: 'Position among its siblings; lower comes first.',
  allow_co_hosts: 'SUB level only: may a host invite co-hosts to pods of this sub-category.',
  max_co_hosts: {
    text: 'SUB level only: most co-hosts one pod may carry.',
    minimum: MIN_CO_HOSTS,
    maximum: MAX_CO_HOSTS,
  },
  min_pax: {
    text: 'SUB level only: the fewest spots a pod of this activity may have. 0 = no minimum.',
    minimum: MIN_PAX_FLOOR,
    maximum: MIN_PAX_CEILING,
  },
  icon_layout_mweb: 'CATEGORY level only: icon placement and size in the mWeb vibe tabber.',
  'icon_layout_mweb.position': 'Where the icon sits by the label; TOP when left out.',
  'icon_layout_mweb.width': 'Icon width in px; kept within 1-200.',
  'icon_layout_mweb.height': 'Icon height in px; kept within 1-200.',
  icon_layout_native: 'CATEGORY level only: icon placement and size in the native app vibe tabber.',
  'icon_layout_native.position': 'Where the icon sits by the label; TOP when left out.',
  'icon_layout_native.width': 'Icon width in px; kept within 1-200.',
  'icon_layout_native.height': 'Icon height in px; kept within 1-200.',
  gift_card_image_front: 'Front artwork URL of the gift card sold under this category; blank for the generated card.',
  gift_card_image_back: 'Back artwork URL of that gift card; blank for none.',
};

const PLAN_FIELDS: Record<string, string> = {
  name: 'Name shown on the plan card.',
  description: 'Description shown on the card.',
  image_url: 'Image URL for the card.',
  features: 'Feature points shown on the card.',
  'features[]': 'One feature.',
  price_label: 'Price text as shown (free text, not charged).',
  is_coming_soon: 'Shows the plan as coming soon.',
  sort_order: 'Position in the list; lower comes first.',
  is_active: 'Listed for members (publicPodPlans) when true.',
};

const SLOT: Record<string, string> = {
  start: 'Slot start, ISO with offset (2026-12-20T15:00:00+05:30).',
  end: 'Slot end, ISO with offset, after start.',
};

const COMPANIONS: Record<string, string> = {
  'input.companions': 'The other people a multi-seat ticket admits: one per seat beyond the buyer. Needed the first time such a ticket is checked in.',
  'input.companions[].name': 'Their name.',
  'input.companions[].phone_extension': 'Country code, e.g. +91.',
  'input.companions[].phone_number': 'Their phone number.',
};

export const POD_WRITE_DOCS: FieldDocs = {
  'MUTATION:clubAdminCreatePod': {
    args: { 'input.host_venue': 'Refused here: only a host adds an external venue, on their own pod.' },
  },
  'MUTATION:hostResubmitPod': {
    args: hostVenueArgs(
      'input.host_venue',
      'An external venue to send to Duncit\'s review: corrected details, or a switch to one. Send no venue_id, slot or offer. Left out, a pod already at an external venue sends the stored details again unless it books a Duncit venue or goes online.'
    ),
  },
  'MUTATION:createPod': {
    summary:
      'Admin (SUPER_ADMIN, CITY_ADMIN or ZONAL_ADMIN): create a pod for any hosts and club. Checks the image, content rules, a future start, price 0-1999 incl. GST, venue cost against payout, the venue minimum business and the activity minimum spots. Books or requests the venue slot or offer, reserves products, claims Loyalty commission offers and writes a CREATE row in the pod history. Hosts join as attendees and co-hosts are invited. Not held to the Minimum Advance Days. An external venue (input.host_venue) is refused here: only a host adds one, on their own pod.',
    args: CREATE_INPUT,
  },
  'MUTATION:createPartnerPod': {
    summary:
      "An active host creates their own pod: they become its only host and first attendee (pod_hosts_id and pod_attendees are overwritten). Same checks as pods_create_pod, plus the host's Minimum Advance Days (counted in the admin time zone) and, for a physical pod, an approved active venue: any venue with a slot or offer, else one the host owns. Another partner's venue must accept before the pod goes online. Instead of a venue the host may give an external one (input.host_venue): the pod stays off sale until Duncit approves it and is charged the external-venue commission, offered only while pods_host_venue_options says own_venue_enabled. Writes a CREATE history row.",
    args: CREATE_INPUT,
  },
  'MUTATION:updatePod': {
    summary:
      'Admin (SUPER_ADMIN, CITY_ADMIN or ZONAL_ADMIN): edit a pod at any stage, a cancelled one included (it is never turned live again). Changed text and media face the content rules; spots stay between the seats sold and the space booked; the price and venue cost are checked again. venue_slot_id or venue_offer moves the booking and releases the old slot. Moving the time or venue tells the attendees. Writes an UPDATE history row.',
    args: { pod_doc_id: POD_ID, ...UPDATE_INPUT },
  },
  'MUTATION:hostUpdatePod': {
    summary:
      "A pod's own host edits its title, description, media, reel, Smart Incentive and spots (up only, never past the space booked). Not on a completed pod. Edits face the content rules; a refused one is logged in the pod history. Writes an UPDATE history row and emails every attendee that the pod changed.",
    args: { pod_doc_id: 'One of your own pods: an id from pods_my_host_pods_table.', ...HOST_INPUT },
  },
  'MUTATION:hostDeletePod': {
    summary:
      "A pod's own host cancels it. Refunds every successful payment (held until the pod's start, or the end of the Finance refund window if sooner, when Hold cancellation refunds is on in Pod Settings), emails and messages the attendees, frees the venue slot, product stock and commission offers, and soft-deletes the pod. Read pods_host_pod_delete_impact first and tell the user who is refunded. Only staff can undo it (pods_revoke_pod_cancellation, before the start), and refunds already paid stay paid.",
    args: {
      pod_doc_id: 'One of your own pods: an id from pods_my_host_pods_table.',
      reason_subject: 'Exactly one of: Event cancelled, Venue unavailable, Low attendance, Rescheduling, Other.',
      reason_note: 'More detail. Required when reason_subject is Other.',
    },
  },
  'MUTATION:addPodStatus': {
    summary: "Add one photo or video to a pod's gallery. Only the pod's hosts or an admin.",
    args: {
      pod_doc_id: POD_ID,
      media: 'The item to add.',
      'media.url': 'An https URL of a photo or video already uploaded (uploads_upload_file).',
      'media.type': 'IMAGE or VIDEO; left out means IMAGE.',
    },
  },
  'MUTATION:deletePod': {
    summary:
      'Admin (SUPER_ADMIN, CITY_ADMIN or ZONAL_ADMIN): cancel a pod as Duncit. Same path as a host cancel: every successful payment is refunded (or held until the start when that setting is on), attendees are emailed and messaged with the reason Cancelled by Duncit, and the slot, stock and offers are freed. pods_revoke_pod_cancellation can bring it back before its start, but refunds already paid stay paid. Deleting an already cancelled pod does nothing more.',
    args: { pod_doc_id: POD_ID },
  },
  'QUERY:podRevokePreview': {
    summary:
      'Admin (SUPER_ADMIN, CITY_ADMIN or ZONAL_ADMIN): whether a cancelled pod can be reopened and what it costs, with the same checks pods_revoke_pod_cancellation refuses on — the venue slot, stock, minimum paid guests and refunds. When requires_replacement_slot is true, pick one of replacement_options and pass it as venue_slot_id to check it. Changes nothing.',
    args: {
      pod_doc_id: 'The cancelled pod: an id from pods_pods_table with lifecycle CANCELLED.',
      venue_slot_id: 'Optional replacement slot to check: an id from replacement_options. Only used when requires_replacement_slot is true.',
    },
  },
  'MUTATION:revokePodCancellation': {
    summary:
      'Admin (SUPER_ADMIN, CITY_ADMIN or ZONAL_ADMIN): reopen a cancelled pod before its start, keeping its id, link, likes and comments. Read pods_pod_revoke_preview first and show the user its blocked_reasons, loss_total, voided_booking_count and next_cutoff_at; call only when can_revoke is true and the user says yes. Refunds already paid stay paid and those bookings are removed. The host, venue and attendees are told in the app.',
    args: {
      pod_doc_id: 'The cancelled pod: an id from pods_pods_table with lifecycle CANCELLED.',
      venue_slot_id: "Replacement venue slot, needed only when the preview's requires_replacement_slot is true: an id from its replacement_options.",
    },
  },
  'MUTATION:incrementPodHits': {
    summary: "Count one view of a pod (adds 1 to pod_hits). Use only for a real view: the count feeds the pod's statistics.",
    args: { pod_doc_id: POD_ID },
  },
  'MUTATION:togglePodLike': {
    summary: "Like a pod as the caller, or unlike it when already liked. A new like notifies the pod's host.",
    args: { pod_doc_id: POD_ID },
  },
  'MUTATION:addPodComment': {
    summary: "Post a public comment on a pod as the caller; the pod's host is notified. Not blank, at most 1000 characters once trimmed.",
    args: { pod_doc_id: POD_ID, text: 'The comment, as members will read it.' },
  },
  'MUTATION:deletePodComment': {
    summary: 'Remove a comment from a pod: your own, or any one as an admin. Cannot be undone.',
    args: { pod_doc_id: POD_ID, comment_id: 'The comment: an id from pods_pod_comments for that pod.' },
  },
  'MUTATION:generateMeetingLink': {
    summary:
      'Admin (SUPER_ADMIN, CITY_ADMIN or ZONAL_ADMIN): ask for a meeting link for a virtual pod. When the platform is not set up on the server it answers requires_oauth and no URL, and a link must be pasted by hand. It books no meeting on the provider; the URL it returns is a generated stand-in, so check it before putting it on a pod.',
    args: {
      platform: 'ZOOM, GOOGLE_MEET or TEAMS. Anything else answers unsupported.',
      title: 'Meeting title.',
      start: 'Start, ISO with offset.',
      end: 'End, ISO with offset.',
    },
  },
  'MUTATION:createPodIdea': {
    summary: 'Post a pod idea as the caller, under a Super › Category › Sub category. It starts PENDING until an admin approves or rejects it. Title at most 160 and description at most 2001 characters once trimmed.',
    args: {
      input: 'The idea.',
      'input.title': IDEA_TEXT.title,
      'input.description': IDEA_TEXT.description,
      'input.super_category_id': 'A SUPER category id from pods_categories.',
      'input.category_id': 'A CATEGORY id under that super category, from pods_categories.',
      'input.sub_category_id': 'A SUB category id under that category, from pods_categories.',
      'input.super_category_name': 'Its name, shown on the idea.',
      'input.category_name': 'Its name, shown on the idea.',
      'input.sub_category_name': 'Its name, shown on the idea.',
    },
  },
  'MUTATION:updatePodIdea': {
    summary: "Change a pod idea's title or description. Its author, or an admin.",
    args: {
      pod_idea_doc_id: IDEA_ID,
      input: 'Only what changes.',
      'input.title': IDEA_TEXT.title,
      'input.description': IDEA_TEXT.description,
    },
  },
  'MUTATION:deletePodIdea': {
    summary: 'Delete a pod idea with its likes and comments, for good. Its author, or an admin.',
    args: { pod_idea_doc_id: IDEA_ID },
  },
  'MUTATION:togglePodIdeaLike': {
    summary: "Like a pod idea as the caller, or unlike it when already liked. A new like notifies the idea's author.",
    args: { pod_idea_doc_id: IDEA_ID },
  },
  'MUTATION:addPodIdeaComment': {
    summary: "Comment on a pod idea as the caller; its author is notified. Not blank, at most 1000 characters once trimmed.",
    args: { pod_idea_doc_id: IDEA_ID, text: 'The comment.' },
  },
  'MUTATION:deletePodIdeaComment': {
    summary: "Remove a comment from a pod idea: the comment's author, the idea's author or an admin. Cannot be undone.",
    args: { pod_idea_doc_id: IDEA_ID, comment_id: 'The comment: an id from the comments of pods_pod_idea.' },
  },
  'MUTATION:sharePodIdea': {
    summary: "Count one share of a pod idea (adds 1 to shares_count). Use only after it was really shared.",
    args: { pod_idea_doc_id: IDEA_ID },
  },
  'MUTATION:setPodIdeaStatus': {
    summary: 'Admin (SUPER_ADMIN, CITY_ADMIN, ZONAL_ADMIN or ALL_PODS_ACCESS): approve, reject or reopen a pod idea. Nobody is notified.',
    args: { pod_idea_doc_id: IDEA_ID, status: 'APPROVED, REJECTED, or PENDING to reopen.' },
  },
  'MUTATION:createCategory': {
    summary:
      'Admin (SUPER_ADMIN or CITY_ADMIN): add a SUPER, CATEGORY or SUB category. A CATEGORY sits under a SUPER, a SUB under a CATEGORY. Co-hosts and min pax are set on SUB only, the icon layout on CATEGORY only.',
    args: {
      input: 'The new category.',
      'input.level': 'SUPER, CATEGORY or SUB.',
      'input.parent_id': 'Required unless SUPER: a SUPER id for a CATEGORY, a CATEGORY id for a SUB, from pods_categories.',
      ...prefixed('input.', CATEGORY_FIELDS),
    },
  },
  'MUTATION:updateCategory': {
    summary: 'Admin (SUPER_ADMIN or CITY_ADMIN): edit a category. Its level and parent cannot change. A new name changes its slug.',
    args: {
      category_id: CATEGORY_ID,
      input: 'Only what changes.',
      'input.is_active': 'Shown in the apps when true.',
      ...prefixed('input.', CATEGORY_FIELDS),
    },
  },
  'MUTATION:deleteCategory': {
    summary:
      "Admin (SUPER_ADMIN or CITY_ADMIN): delete a category and everything under it, for good: its child categories, every club in the branch and those clubs' pods (removed outright: no refunds, no messages), and for a SUPER its FAQs, FAQ submissions and activity pings. Cannot be undone. Prefer updating it to is_active false; confirm with the user before running it.",
    args: { category_id: CATEGORY_ID },
  },
  'MUTATION:createInterview': {
    summary:
      'Ask for a host or venue onboarding interview as the caller, with 1 to 5 preferred slots. Starts PENDING; the applicant gets a confirmation email and the admins a notice.',
    args: {
      input: 'The request.',
      'input.type': 'HOST or VENUE.',
      'input.applicant_name': 'Applicant name.',
      'input.applicant_email': 'Applicant email; the confirmation goes there.',
      'input.applicant_phone': 'Applicant phone.',
      'input.about': 'About the applicant and what they want to host or offer.',
      'input.business_name': 'Venue or business name.',
      'input.business_address': 'Business address.',
      'input.city': 'City.',
      'input.zone': 'Zone.',
      'input.preferred_slots': 'Times that suit the applicant: 1 to 5.',
      'input.preferred_slots[].start': SLOT.start,
      'input.preferred_slots[].end': SLOT.end,
    },
  },
  'MUTATION:updateInterview': {
    summary:
      "Admin (SUPER_ADMIN or CITY_ADMIN): schedule or decide an interview. Setting scheduled_slot moves a PENDING one to SCHEDULED; scheduling emails the applicant the slot and meeting link.",
    args: {
      interview_doc_id: INTERVIEW_ID,
      input: 'Only what changes.',
      'input.status': 'New status.',
      'input.scheduled_slot': 'The agreed slot.',
      'input.scheduled_slot.start': SLOT.start,
      'input.scheduled_slot.end': SLOT.end,
      'input.meeting_link': 'Meeting link sent to the applicant.',
      'input.admin_notes': 'Internal notes.',
    },
  },
  'MUTATION:deleteInterview': {
    summary: 'Admin (SUPER_ADMIN or CITY_ADMIN): delete an interview request for good. Nobody is told. Answers false when it did not exist.',
    args: { interview_doc_id: INTERVIEW_ID },
  },
  'MUTATION:deletePodDraft': {
    summary: "Delete one of the caller's own Create Pod drafts, for good.",
    args: { draft_id: DRAFT_ID },
  },
  'MUTATION:publishPodDraft': {
    summary:
      "Turn one of the caller's own drafts into a real pod, exactly as pods_create_partner_pod does with the same input and checks (active host, venue, Minimum Advance Days), then delete the draft. The draft's saved fields are not used: send the full pod.",
    args: { draft_id: DRAFT_ID, ...CREATE_INPUT },
  },
  'MUTATION:createPodPlan': {
    summary: 'Admin (SUPER_ADMIN or CITY_ADMIN): add a pod plan card. The key must be new.',
    args: {
      input: 'The plan.',
      'input.key': 'Unique key, stored lower-case.',
      ...prefixed('input.', PLAN_FIELDS),
    },
  },
  'MUTATION:updatePodPlan': {
    summary: 'Admin (SUPER_ADMIN or CITY_ADMIN): edit a pod plan card. Its key cannot change.',
    args: { plan_id: PLAN_ID, input: 'Only what changes.', ...prefixed('input.', PLAN_FIELDS) },
  },
  'MUTATION:deletePodPlan': {
    summary: 'Admin (SUPER_ADMIN or CITY_ADMIN): delete a pod plan. A built-in plan comes back at the next server start; set is_active false to hide one.',
    args: { plan_id: PLAN_ID },
  },
  'MUTATION:verifyEventTicketQr': {
    summary:
      'Staff (SUPER_ADMIN, CITY_ADMIN, ZONAL_ADMIN or FINANCE_MANAGER): read a ticket QR without changing anything: valid, already checked in (with when), cancelled, or invalid. Use pods_check_in_event_ticket to mark attendance.',
    args: { token: 'The text inside the QR code on the ticket.' },
  },
  'MUTATION:checkInEventTicket': {
    summary:
      'Staff (SUPER_ADMIN, CITY_ADMIN, ZONAL_ADMIN or FINANCE_MANAGER): mark a ticket holder present through the attendance service, by QR or ticket id. A cancelled ticket or spot is refused; a multi-seat ticket needs its companions. The member is notified. Checking in an already checked-in ticket changes nothing.',
    args: {
      input: 'Give token or ticket_doc_id.',
      'input.token': 'The text inside the ticket QR code.',
      'input.ticket_doc_id': 'The ticket: an id from pods_event_tickets_table.',
      ...COMPANIONS,
    },
  },
  'QUERY:myPodScheduleChange': {
    summary:
      "The signed-in person's own open choice on a pod whose time or venue changed after they paid: the plan before and now, and refund_amount, what giving up the spot pays back. Null when there is nothing to choose.",
    args: { pod_doc_id: 'The pod they booked: the pod id of one of their own bookings.' },
  },
  'MUTATION:answerPodScheduleChange': {
    summary:
      "Answer pods_my_pod_schedule_change for the signed-in person's own booking. accept true keeps the spot. accept false gives it up for a full refund with no back-out deduction, voids the ticket and cancels products not yet sent; it cannot be undone. Show both plans and refund_amount first. Refused once the pod has started, after check-in, or when the pod moved again.",
    args: {
      pod_doc_id: 'The pod they booked: the same id pods_my_pod_schedule_change was read with.',
      change_id: 'The id pods_my_pod_schedule_change returned, so the answer fits what the person was shown.',
      accept: 'true keeps the spot, false gives it up for the refund.',
    },
  },
  'MUTATION:redeemPodReferral': {
    summary:
      "Join a pod as the caller through a member's referral link: the referrer is recorded and a seat taken. Not your own link. A free pod goes through the free join; on a paid pod a JOINED booking is made without a payment. Already joined answers with the booking.",
    args: { token: 'The referral code from the link a member shared.' },
  },
};
