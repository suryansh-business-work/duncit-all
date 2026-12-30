/**
 * Template DRAFTS for scenarios the code introduced ahead of AiSensy.
 *
 * The registry (`whatsapp.events.ts`) pins which campaign a scenario posts and
 * how many values it fills; the body lives at AiSensy, approved by Meta. A new
 * scenario therefore ships with a campaign name nothing at AiSensy answers to,
 * and the Automation board shows `No AiSensy campaign named "…"` until an
 * operator writes the template by hand in the Templates tab — copying the
 * placeholder order out of the registry and hoping it matches.
 *
 * A draft here is that wording, written once beside the registry entry it
 * belongs to, so `provision` on the Automation board can submit it as-is: the
 * template first (Meta decides, asynchronously), then the campaign once the
 * template is APPROVED — a press the funnel also makes by itself, on the first
 * send AiSensy refuses for lacking the campaign. The template takes the
 * campaign's name, so a reader of the board sees one name in both columns.
 *
 * Only scenarios that were never provisioned belong here. Once a campaign is
 * LIVE the draft is inert — the board offers nothing for a row that has one.
 * `check:whatsapp` verifies each draft's `{{n}}` count against its params.
 */

export interface WaTemplateDraft {
  /** Meta's category — UTILITY for a message about something the person is already part of. */
  readonly category: 'UTILITY' | 'MARKETING';
  /** The full language NAME AiSensy expects. */
  readonly language: 'English';
  /** The body, `{{n}}` per registry param in order. Meta rejects a body that
   * starts or ends on a placeholder, or puts two side by side. */
  readonly body: string;
  /** The same body with sample values in place — what Meta reviews. */
  readonly sample: string;
  /**
   * An IMAGE header, or a FILE one (a document, AiSensy's name for it), submitted as the template's `type` exactly as the
   * Templates tab submits one. Absent means a plain TEXT template.
   *
   * No sample asset travels with it: the code that creates templates has no
   * field for one (`createTemplate` in aisensy.project) and the asset is
   * supplied per send. Each send offers its own through `assets`, and
   * the platform default for that kind under Marketing > WhatsApp > Settings covers a
   * send that has none.
   */
  readonly header?: 'IMAGE' | 'FILE';
}

export const WA_TEMPLATE_DRAFTS: Readonly<Record<string, WaTemplateDraft>> = {
  USER_CHALLENGE_LIVE: {
    // UTILITY: it reaches only confirmed attendees of a pod they booked, about
    // something happening at that pod right now.
    category: 'UTILITY',
    language: 'English',
    body:
      'Hi {{1}}, your Duncit challenge is now LIVE! Pod: {{2}}. Challenge: {{3}}. ' +
      'Follow live scores and participate here: {{4}} ' +
      'Enjoy your Pod! — Team Duncit',
    sample:
      'Hi Aarav, your Duncit challenge is now LIVE! Pod: Sunday Badminton Doubles. Challenge: Doubles Knockout. ' +
      'Follow live scores and participate here: https://mweb.duncit.com/pod/66f0a1/challenges/66f0b2/live ' +
      'Enjoy your Pod! — Team Duncit',
  },
  USER_CHALLENGE_RESULT: {
    category: 'UTILITY',
    language: 'English',
    body:
      'Hi {{1}}, the results for {{2}} are now available! Pod: {{3}}. ' +
      'View final scores and winners: {{4}} ' +
      'Thanks for participating with Duncit!',
    sample:
      'Hi Aarav, the results for Doubles Knockout are now available! Pod: Sunday Badminton Doubles. ' +
      'View final scores and winners: https://mweb.duncit.com/pod/66f0a1/challenges/66f0b2/live ' +
      'Thanks for participating with Duncit!',
  },
  USER_CONTACT_INVITE: {
    // MARKETING: everything but the city launch below tells somebody about a pod
    // they are already part of, and this one arrives at a number that has never
    // heard of Duncit. Categorising it UTILITY is how a WhatsApp number gets
    // taken down.
    category: 'MARKETING',
    language: 'English',
    body:
      'Hi {{1}}, {{2}} is inviting you to Duncit — the app for joining pods and meetups near you. ' +
      'Sign up and you BOTH earn {{3}} Duncit Coins. ' +
      'Use referral code {{4}} when you join, or open this link and it is filled in for you: {{5}} ' +
      '— Team Duncit',
    sample:
      'Hi Ritu, Meera Nair is inviting you to Duncit — the app for joining pods and meetups near you. ' +
      'Sign up and you BOTH earn 50 Duncit Coins. ' +
      'Use referral code DUN-9F3A2C when you join, or open this link and it is filled in for you: ' +
      'https://mweb.duncit.com/register?ref=DUN-9F3A2C ' +
      '— Team Duncit',
  },
  USER_CITY_LAUNCHED: {
    // MARKETING too: the member asked to hear about the launch, but the message
    // promotes a city opening rather than anything they have booked.
    category: 'MARKETING',
    language: 'English',
    body:
      'Hi {{1}}, good news — Duncit is now live in {{2}}! ' +
      'You asked us to tell you when we launched there. Find pods and clubs near you: {{3}} ' +
      '— Team Duncit',
    sample:
      'Hi Ritu, good news — Duncit is now live in Ahmedabad! ' +
      'You asked us to tell you when we launched there. Find pods and clubs near you: https://mweb.duncit.com ' +
      '— Team Duncit',
  },
  HOST_POD_CANCELLATION_RISK: {
    category: 'UTILITY',
    language: 'English',
    body:
      'Hi {{1}}, your pod {{2}} on {{3}} at {{4}} is at risk of being cancelled. ' +
      'The bookings so far cannot cover the venue cost: it is short by {{5}}. ' +
      'Bookings needed: {{6}}. ' +
      'If it is still short by {{7}} it will be cancelled automatically and everyone refunded. ' +
      'Share your pod now: {{8}} — or ask your Club Admin about a cheaper slot or a different ticket price. Team Duncit',
    sample:
      'Hi Meera, your pod Sunday Badminton Doubles on 24 Aug 2026 at 07:00 AM is at risk of being cancelled. ' +
      'The bookings so far cannot cover the venue cost: it is short by ₹1200. ' +
      'Bookings needed: 3 more bookings. ' +
      'If it is still short by 23 Aug 2026, 07:00 AM it will be cancelled automatically and everyone refunded. ' +
      'Share your pod now: https://mweb.duncit.com/club/noida-badminton/pod/DUN-POD-4821 — or ask your Club Admin about a cheaper slot or a different ticket price. Team Duncit',
  },
  CLUB_ADMIN_POD_CANCELLATION_RISK: {
    category: 'UTILITY',
    language: 'English',
    body:
      'Hi {{1}}, the pod {{2}} on {{3}} at {{4}}, hosted by {{5}}, is at risk of being cancelled. ' +
      'The bookings so far cannot cover the venue cost: it is short by {{6}}. ' +
      'Bookings needed: {{7}}. ' +
      'If it is still short by {{8}} it will be cancelled automatically and everyone refunded. ' +
      'Help the host fill it, or change the venue slot or the ticket price: {{9}} — Team Duncit',
    sample:
      'Hi Rohit, the pod Sunday Badminton Doubles on 24 Aug 2026 at 07:00 AM, hosted by Meera Nair, is at risk of being cancelled. ' +
      'The bookings so far cannot cover the venue cost: it is short by ₹1200. ' +
      'Bookings needed: 3 more bookings. ' +
      'If it is still short by 23 Aug 2026, 07:00 AM it will be cancelled automatically and everyone refunded. ' +
      'Help the host fill it, or change the venue slot or the ticket price: https://partners-app.duncit.com/club-admin/clubs/66f1/pods/66f2 — Team Duncit',
  },
  /*
   * The monthly Host Performance pair (Club Admin host management). The host
   * hears their own month; the club admin hears which hosts need a call — and
   * that the call is to understand what is in the way and help, not to chase.
   */
  HOST_MONTHLY_PERFORMANCE: {
    category: 'UTILITY',
    language: 'English',
    body:
      'Hi {{1}}, here is your {{2}} pod summary for {{3}}. ' +
      'Monthly target: {{4}} pods. Completed: {{5}}. Performance score: {{6}}. ' +
      '{{7}} Your Club Admin may get in touch to hear what is getting in the way and help you run more pods. ' +
      'Plan your next pod: {{8}} — Team Duncit',
    sample:
      'Hi Meera, here is your Noida Badminton Club pod summary for October 2026. ' +
      'Monthly target: 8 pods. Completed: 5. Performance score: 63%. ' +
      'Run 3 more pods next month to reach your target. Your Club Admin may get in touch to hear what is getting in the way and help you run more pods. ' +
      'Plan your next pod: https://mweb.duncit.com/create-pod — Team Duncit',
  },
  CLUB_ADMIN_HOST_PERFORMANCE_ALERT: {
    category: 'UTILITY',
    language: 'English',
    body:
      'Hi {{1}}, in {{2}} last month ({{3}}) {{4}} hosts need your attention: ' +
      '{{5}} have not run a pod recently and {{6}} are below their monthly pod target. ' +
      'Please call or message them to understand their challenges and help them conduct more pods. ' +
      'See each host, their contact details and score: {{7}} — Team Duncit',
    sample:
      'Hi Rohit, in Noida Badminton Club last month (October 2026) 3 hosts need your attention: ' +
      '2 have not run a pod recently and 3 are below their monthly pod target. ' +
      'Please call or message them to understand their challenges and help them conduct more pods. ' +
      'See each host, their contact details and score: https://partners-app.duncit.com/club-admin/clubs/66f1/hosts — Team Duncit',
  },
  /*
   * The four onboarding rejections.
   *
   * One per partner kind because the applicant applied as one of them, and the
   * sentence that follows the reason differs: a venue re-lists, a brand
   * re-applies with its catalogue. Both ways out of an application now send
   * these — the Reject on the meeting schedule and the Deny after the interview
   * are the same news to the applicant, so they carry the same campaign.
   *
   * `venue_rejected_onboarding` is already LIVE at AiSensy, so its draft is
   * inert (the board offers nothing for a row that has a campaign). The other
   * three have never been created: `host_onboarding_rejection` is the gap the
   * registry has carried a note about, and its two siblings the same.
   */
  HOST_ONBOARDING_REJECTED: {
    category: 'UTILITY',
    language: 'English',
    body:
      'Hi {{1}}, thank you for applying to host pods on Duncit. We are not able to take your application forward right now. ' +
      'Reason: {{2}}. ' +
      'You can fill the survey again and book a fresh onboarding slot from Earn with Duncit whenever you are ready. — Team Duncit',
    sample:
      'Hi Meera, thank you for applying to host pods on Duncit. We are not able to take your application forward right now. ' +
      'Reason: The pod plan shared in the interview did not cover safety and group size. ' +
      'You can fill the survey again and book a fresh onboarding slot from Earn with Duncit whenever you are ready. — Team Duncit',
  },
  VENUE_ONBOARDING_REJECTED: {
    category: 'UTILITY',
    language: 'English',
    body:
      'Hi {{1}}, thank you for your interest in listing your venue on Duncit. We are not able to take your application forward right now. ' +
      'Reason: {{2}}. ' +
      'You can fill the survey again and book a fresh onboarding slot from Earn with Duncit whenever you are ready. — Team Duncit',
    sample:
      'Hi Prakhar, thank you for your interest in listing your venue on Duncit. We are not able to take your application forward right now. ' +
      'Reason: The venue photos and safety certificates were incomplete. ' +
      'You can fill the survey again and book a fresh onboarding slot from Earn with Duncit whenever you are ready. — Team Duncit',
  },
  ECOMM_BRAND_SUBMITTED: {
    category: 'UTILITY',
    language: 'English',
    body:
      'Hi {{1}}, your brand {{2}} has been submitted for review on Duncit. Our Products team verifies every detail — ' +
      'business, documents, ShipRocket and Razorpay connections — and you will hear from us once it is approved. — Team Duncit',
    sample:
      'Hi Ananya, your brand Yonex has been submitted for review on Duncit. Our Products team verifies every detail — ' +
      'business, documents, ShipRocket and Razorpay connections — and you will hear from us once it is approved. — Team Duncit',
  },
  ECOMM_BRAND_REJECTED: {
    category: 'UTILITY',
    language: 'English',
    body:
      'Hi {{1}}, we could not approve your brand {{2}} this time. Reason: {{3}}. ' +
      'Open the Partners console, update the brand and submit it again whenever you are ready. — Team Duncit',
    sample:
      'Hi Ananya, we could not approve your brand Yonex this time. Reason: The GST certificate does not match the registered business name. ' +
      'Open the Partners console, update the brand and submit it again whenever you are ready. — Team Duncit',
  },
  ECOMM_BRAND_DELETED: {
    category: 'UTILITY',
    language: 'English',
    body:
      'Hi {{1}}, your brand {{2}} has been removed from Duncit along with its warehouses. ' +
      'Orders already placed are not affected. You can register a new brand from the Partners console at any time. — Team Duncit',
    sample:
      'Hi Ananya, your brand Yonex has been removed from Duncit along with its warehouses. ' +
      'Orders already placed are not affected. You can register a new brand from the Partners console at any time. — Team Duncit',
  },
  ECOMM_ONBOARDING_REJECTED: {
    category: 'UTILITY',
    language: 'English',
    body:
      'Hi {{1}}, thank you for applying to sell your brand on Duncit. We are not able to take your application forward right now. ' +
      'Reason: {{2}}. ' +
      'You can fill the survey again and book a fresh onboarding slot from Earn with Duncit whenever you are ready. — Team Duncit',
    sample:
      'Hi Rohit, thank you for applying to sell your brand on Duncit. We are not able to take your application forward right now. ' +
      'Reason: The catalogue shared did not match the categories Duncit sells today. ' +
      'You can fill the survey again and book a fresh onboarding slot from Earn with Duncit whenever you are ready. — Team Duncit',
  },
  CLUB_ADMIN_ONBOARDING_REJECTED: {
    category: 'UTILITY',
    language: 'English',
    body:
      'Hi {{1}}, thank you for applying to run a club on Duncit. We are not able to take your application forward right now. ' +
      'Reason: {{2}}. ' +
      'You can fill the survey again and book a fresh onboarding slot from Earn with Duncit whenever you are ready. — Team Duncit',
    sample:
      'Hi Ritu, thank you for applying to run a club on Duncit. We are not able to take your application forward right now. ' +
      'Reason: The interview did not cover how the club would be run week to week. ' +
      'You can fill the survey again and book a fresh onboarding slot from Earn with Duncit whenever you are ready. — Team Duncit',
  },
  /*
   * The three Request Change offers. The fifth value differs per role, because
   * `podChangeRequest.notify` sends what each of them needs to decide: the club
   * to a venue and a club admin, the venue to a host.
   */
  VENUE_OFFER_RECEIVED: {
    category: 'UTILITY',
    language: 'English',
    body:
      'Hi {{1}}, you have a booking offer for the pod {{2}} on {{3}} at {{4}} from host {{5}}. ' +
      'Offer: {{6}} for {{7}}, and you receive {{8}}. Needed from the venue: {{9}}. Request: {{10}}. ' +
      'Please answer by {{11}} — accept, decline or counter in your venue chat: {{12}} — Team Duncit',
    sample:
      'Hi Rohit, you have a booking offer for the pod Sunday Badminton Doubles on 24 Aug 2026 at 07:00 AM – 09:00 AM from host Meera Nair. ' +
      'Offer: ₹500 per guest for 8–20 guests, and you receive ₹4,720–₹11,800. Needed from the venue: Projector; Snacks for 20. Request: Please keep the AC on. ' +
      'Please answer by 23 Aug 2026, 07:00 PM — accept, decline or counter in your venue chat: https://partners.duncit.com/venues/pods/64f/chat — Team Duncit',
  },
  HOST_VENUE_COUNTER_OFFER: {
    category: 'UTILITY',
    language: 'English',
    body:
      'Hi {{1}}, the venue answered your booking offer for {{2}} on {{3}} at {{4}}. {{5}} offers {{6}} for {{7}}, costing the pod {{8}}. ' +
      'The venue provides: {{9}}. Note: {{10}}. ' +
      'Please answer by {{11}} — accept, decline or counter back in your venue chat: {{12}} — Team Duncit',
    sample:
      'Hi Meera, the venue answered your booking offer for Sunday Badminton Doubles on 24 Aug 2026 at 07:00 AM – 09:00 AM. Sector 62 Sports Arena offers ₹550 per guest for 10–20 guests, costing the pod ₹6,490–₹12,980. ' +
      'The venue provides: Projector; Snacks for 20. Note: Snacks are veg only. ' +
      'Please answer by 23 Aug 2026, 07:00 PM — accept, decline or counter back in your venue chat: https://duncit.com/venue-chat/64f — Team Duncit',
  },
  VENUE_CHANGE_REQUEST_OFFER: {
    category: 'UTILITY',
    language: 'English',
    body:
      'Hi {{1}}, a Duncit pod needs a new venue. The pod {{2}} on {{3}} at {{4}} for {{5}} is looking for a venue after its current one asked to step away. ' +
      'Open your Venue Studio to take the slot or pass on it: {{6}} — Team Duncit',
    sample:
      'Hi Prakhar, a Duncit pod needs a new venue. The pod Sunday Badminton Doubles on 24 Aug 2026 at 07:00 AM for Noida Badminton Club is looking for a venue after its current one asked to step away. ' +
      'Open your Venue Studio to take the slot or pass on it: https://mweb.duncit.com/change-requests — Team Duncit',
  },
  HOST_CHANGE_REQUEST_OFFER: {
    category: 'UTILITY',
    language: 'English',
    body:
      'Hi {{1}}, a Duncit pod needs a new host. The pod {{2}} on {{3}} at {{4}}, held at {{5}}, is looking for a host after its current one asked to step away. ' +
      'Open your Host Studio to take it on or pass: {{6}} — Team Duncit',
    sample:
      'Hi Meera, a Duncit pod needs a new host. The pod Sunday Badminton Doubles on 24 Aug 2026 at 07:00 AM, held at Sector 62 Sports Arena, is looking for a host after its current one asked to step away. ' +
      'Open your Host Studio to take it on or pass: https://mweb.duncit.com/change-requests — Team Duncit',
  },
  CLUB_ADMIN_CHANGE_REQUEST_OFFER: {
    category: 'UTILITY',
    language: 'English',
    body:
      'Hi {{1}}, a Duncit pod needs a new club admin. The pod {{2}} on {{3}} at {{4}} in {{5}} is looking for a club admin after its current one asked to step away. ' +
      'Open your Club Studio to take it on or pass: {{6}} — Team Duncit',
    sample:
      'Hi Rohit, a Duncit pod needs a new club admin. The pod Sunday Badminton Doubles on 24 Aug 2026 at 07:00 AM in Noida Badminton Club is looking for a club admin after its current one asked to step away. ' +
      'Open your Club Studio to take it on or pass: https://mweb.duncit.com/change-requests — Team Duncit',
  },
  /*
   * Sent when a support agent first opens the ticket, which is what the campaign
   * is named for. There was never a template behind it; the nearest one,
   * `support_update`, takes four values to this scenario's three. It was first
   * named `support_ticket_seen`, a name AiSensy still holds and will not reissue.
   */
  SUPPORT_TICKET_UPDATED: {
    category: 'UTILITY',
    language: 'English',
    body:
      'Hi {{1}}, our support team has opened your ticket {{2}} about {{3}} and is working on it. ' +
      'We will reply in the ticket as soon as we can. — Team Duncit',
    sample:
      'Hi Meera, our support team has opened your ticket ST-4F2A9C about Refund not received for my pod booking and is working on it. ' +
      'We will reply in the ticket as soon as we can. — Team Duncit',
  },
  /*
   * A host picked a club on Create Pod step 1 and none of its venues has an
   * open slot, so the pod cannot be planned there. The club admin is the one
   * who can get the club's venues to publish availability.
   */
  CLUB_ADMIN_VENUE_SLOTS_NEEDED: {
    category: 'UTILITY',
    language: 'English',
    body:
      'Hi {{1}}, a host could not create a pod in your club {{2}} because none of its venues has an open slot right now. ' +
      'Please speak to the venues of this club and ask them to publish available slots so hosts can plan pods there. ' +
      'The host who asked is {{3}}, and you can reach them on {{4}}. Open the club: {{5}} — Team Duncit',
    sample:
      'Hi Rohit, a host could not create a pod in your club Noida Badminton Club because none of its venues has an open slot right now. ' +
      'Please speak to the venues of this club and ask them to publish available slots so hosts can plan pods there. ' +
      'The host who asked is Meera Nair, and you can reach them on +91 98765 43210. ' +
      'Open the club: https://partners-app.duncit.com/club-admin/clubs/66f1c2a9e4b0a1d2c3f4e5a6 — Team Duncit',
  },
  /*
   * Duncit cancelled a Pod Shop order (an operator, or a brand withdrawing the
   * product). The buyer is owed an apology and the refund, in one message.
   */
  POD_SHOP_ORDER_CANCELLED: {
    category: 'UTILITY',
    language: 'English',
    body:
      'Hi {{1}}, we are sorry — your Duncit order {{2}} had to be cancelled. ' +
      'A full refund of {{3}} is on its way to your original payment (banks take 5-7 working days). ' +
      'See your orders: {{4}} — Team Duncit',
    sample:
      'Hi Aarav, we are sorry — your Duncit order ord_mu8319d825afec77 had to be cancelled. ' +
      'A full refund of Rs 1180.00 is on its way to your original payment (banks take 5-7 working days). ' +
      'See your orders: https://mweb.duncit.com/orders — Team Duncit',
  },
  POD_SHOP_RETURN_UPDATE: {
    category: 'UTILITY',
    language: 'English',
    body: 'Hi {{1}}, an update on your Duncit return {{2}}: {{3}}. Track it here: {{4}} — Team Duncit',
    sample:
      'Hi Aarav, an update on your Duncit return RET-7F3A21: approved, a courier will collect it. ' +
      'Track it here: https://mweb.duncit.com/orders — Team Duncit',
  },
  ECOMM_DELETION_UPDATE: {
    category: 'UTILITY',
    language: 'English',
    body:
      'Hi {{1}}, your request to delete {{2}} on Duncit has been {{3}}. ' +
      'You can follow it in the partner portal. — Team Duncit',
    sample:
      'Hi Ananya, your request to delete Yonex Mavis 350 on Duncit has been approved, it will be deleted on 12 Nov 2026. ' +
      'You can follow it in the partner portal. — Team Duncit',
  },
  USER_REPORT_RECEIVED: {
    category: 'UTILITY',
    language: 'English',
    body:
      'Hi {{1}}, thanks for your report. Our Legal team reviews every report and will email you when it is decided. ' +
      'Your reference is {{2}}. — Team Duncit',
    sample:
      'Hi Aarav, thanks for your report. Our Legal team reviews every report and will email you when it is decided. ' +
      'Your reference is RPT-000042. — Team Duncit',
  },
  USER_PROFILE_BLOCKED: {
    category: 'UTILITY',
    language: 'English',
    body:
      'Hi {{1}}, you blocked {{2}} on Duncit. They can no longer follow you or see your posts, and they have not been told. ' +
      'You can unblock them from their profile at any time. — Team Duncit',
    sample:
      'Hi Aarav, you blocked Rohan Mehta on Duncit. They can no longer follow you or see your posts, and they have not been told. ' +
      'You can unblock them from their profile at any time. — Team Duncit',
  },
  /*
   * Venue food orders — a guest scans the venue QR, orders and pays the venue.
   * The guest's links open their own order page (status, invoice, rating); the
   * owner's open the order board in the Partner console.
   *
   * All eight carry an IMAGE header. The order messages send the first ordered
   * dish's photo (else the venue's cover, else its first gallery picture); the
   * two event messages send the pod's own picture (else the venue's), and the
   * subscription confirmation the venue's. With none, the platform default.
   *
   * The link stays in the body on purpose. Template creation here cannot add a
   * button, so a CTA button is the operator's to add when building the template
   * by hand at AiSensy: a URL button whose link is the link's fixed start plus
   * ONE variable at the end — e.g. "Track order" →
   * `https://mweb.duncit.com/{{1}}`, "Open order board" →
   * `https://partners-app.duncit.com/{{1}}`, "View event" →
   * `https://duncit.com/{{1}}`. After Reconcile the send fills it with the rest
   * of the body's link (see whatsapp.button); a link that does not fit it, or a
   * template without one, sends with no button value at all.
   */
  VENUE_FOOD_ORDER_PLACED: {
    header: 'IMAGE',
    category: 'UTILITY',
    language: 'English',
    body:
      'Hi {{1}}, your food order {{2}} at {{3}} is confirmed and paid ({{4}}). ' +
      'Track it and download your invoice here: {{5}} — Team Duncit',
    sample:
      'Hi Aarav, your food order FOOD-000005 at Dek Cafe is confirmed and paid (Rs 430.20). ' +
      'Track it and download your invoice here: https://mweb.duncit.com/venue/66f0a1/food-order/66f0b2 — Team Duncit',
  },
  VENUE_FOOD_ORDER_READY: {
    header: 'IMAGE',
    category: 'UTILITY',
    language: 'English',
    body: 'Hi {{1}}, your food order {{2}} at {{3}} is ready. See your order: {{4}} — Team Duncit',
    sample:
      'Hi Aarav, your food order FOOD-000005 at Dek Cafe is ready. ' +
      'See your order: https://mweb.duncit.com/venue/66f0a1/food-order/66f0b2 — Team Duncit',
  },
  VENUE_FOOD_ORDER_SERVED: {
    header: 'IMAGE',
    // UTILITY: it reaches only the guest of an order that was just served, about that order.
    category: 'UTILITY',
    language: 'English',
    body:
      'Hi {{1}}, your food order {{2}} at {{3}} has been served. We hope you enjoyed it! ' +
      'Tell the venue how it was, with a photo if you like: {{4}} — Team Duncit',
    sample:
      'Hi Aarav, your food order FOOD-000005 at Dek Cafe has been served. We hope you enjoyed it! ' +
      'Tell the venue how it was, with a photo if you like: https://mweb.duncit.com/venue/66f0a1/food-order/66f0b2 — Team Duncit',
  },
  VENUE_FOOD_ORDER_CANCELLED: {
    header: 'IMAGE',
    category: 'UTILITY',
    language: 'English',
    body:
      'Hi {{1}}, we are sorry — your food order {{2}} at {{3}} was cancelled by the venue. ' +
      'A full refund of {{4}} is on its way to your original payment (banks take 5-7 working days). ' +
      'See your order: {{5}} — Team Duncit',
    sample:
      'Hi Aarav, we are sorry — your food order FOOD-000005 at Dek Cafe was cancelled by the venue. ' +
      'A full refund of Rs 430.20 is on its way to your original payment (banks take 5-7 working days). ' +
      'See your order: https://mweb.duncit.com/venue/66f0a1/food-order/66f0b2 — Team Duncit',
  },
  VENUE_FOOD_ORDER_RECEIVED: {
    header: 'IMAGE',
    category: 'UTILITY',
    language: 'English',
    body:
      'Hi {{1}}, new paid food order {{2}} at {{3}} for {{4}}. Table: {{5}}. ' +
      'Open your order board to accept it: {{6}} — Team Duncit',
    sample:
      'Hi Rohan, new paid food order FOOD-000005 at Dek Cafe for Rs 430.20. Table: T4. ' +
      'Open your order board to accept it: https://partners-app.duncit.com/venues/food-orders — Team Duncit',
  },
  VENUE_FOOD_FEEDBACK_RECEIVED: {
    header: 'IMAGE',
    category: 'UTILITY',
    language: 'English',
    body:
      'Hi {{1}}, a guest rated food order {{2}} at {{3}}: {{4}}. ' +
      'Read the feedback on your order board: {{5}} — Team Duncit',
    sample:
      'Hi Rohan, a guest rated food order FOOD-000005 at Dek Cafe: 4/5. ' +
      'Read the feedback on your order board: https://partners-app.duncit.com/venues/food-orders — Team Duncit',
  },
  VENUE_EVENTS_SUBSCRIBED: {
    header: 'IMAGE',
    // UTILITY: a confirmation of something the person just asked for at checkout.
    category: 'UTILITY',
    language: 'English',
    body:
      'Hi {{1}}, you are subscribed to events at {{2}}. We will message you when a new pod is announced there. ' +
      'See what is on now: {{3}} — Team Duncit',
    sample:
      'Hi Aarav, you are subscribed to events at Dek Cafe. We will message you when a new pod is announced there. ' +
      'See what is on now: https://duncit.com/77llaprJ — Team Duncit',
  },
  VENUE_NEW_EVENT: {
    header: 'IMAGE',
    // MARKETING: an announcement of something new, to people who opted in.
    category: 'MARKETING',
    language: 'English',
    body:
      'Hi {{1}}, a new pod is happening at {{2}}: {{3}} on {{4}} at {{5}}. ' +
      'See the details and grab your spot: {{6}} — Team Duncit',
    sample:
      'Hi Aarav, a new pod is happening at Dek Cafe: Board Games Night on 18 Oct 2026 at 07:00 PM. ' +
      'See the details and grab your spot: https://duncit.com/4hT9xQa — Team Duncit',
  },

  // --- Communication gaps closed 2026-10-15. Plain text only: no emoji. -----
  // A scenario that shares its campaign with others (the payout, bank-detail
  // and meeting-reminder rows) carries ONE draft, on its first key: the
  // template is one at AiSensy, and provisioning it twice would be refused.
  USER_POD_RESCHEDULED: {
    category: 'UTILITY',
    language: 'English',
    body:
      'Hi {{1}}, your Duncit pod {{2}} has moved. It now takes place on {{3}} at {{4}}, at {{5}}. ' +
      'Your spot has moved with it, so there is nothing to rebook. Pod details: {{6}} Team Duncit',
    sample:
      'Hi Aarav, your Duncit pod Sunday Badminton Doubles has moved. It now takes place on 25 Aug 2026 at 08:00 AM, at Smash Arena. ' +
      'Your spot has moved with it, so there is nothing to rebook. Pod details: https://mweb.duncit.com/club/sunset-club/pod/sunday-badminton Team Duncit',
  },
  USER_POD_REMINDER_SAMEDAY: {
    category: 'UTILITY',
    language: 'English',
    body:
      'Hi {{1}}, a quick reminder that {{2}} is today at {{3}}, at {{4}}. ' +
      'Please leave in good time. Pod details and directions: {{5}} See you there, Team Duncit',
    sample:
      'Hi Aarav, a quick reminder that Sunday Badminton Doubles is today at 07:00 AM, at Smash Arena. ' +
      'Please leave in good time. Pod details and directions: https://mweb.duncit.com/club/sunset-club/pod/sunday-badminton See you there, Team Duncit',
  },
  USER_REFUND_PROCESSED: {
    category: 'UTILITY',
    language: 'English',
    body:
      'Hi {{1}}, your refund of {{2}} for {{3}} has been processed. ' +
      'It usually reaches your original payment method within {{4}} working days. Team Duncit',
    sample:
      'Hi Aarav, your refund of Rs 450.00 for Sunday Badminton Doubles has been processed. ' +
      'It usually reaches your original payment method within 5-7 working days. Team Duncit',
  },
  USER_CLUB_WELCOME: {
    // MARKETING: a welcome after a follow invites them to come back for pods; Meta treats that as promotional.
    category: 'MARKETING',
    language: 'English',
    body:
      'Hi {{1}}, welcome to {{2}} on Duncit! You will hear about new pods, changes and meetups here. ' +
      'See what is coming up and book your spot: {{3}} Team Duncit',
    sample:
      'Hi Aarav, welcome to Lucknow Sketchers on Duncit! You will hear about new pods, changes and meetups here. ' +
      'See what is coming up and book your spot: https://mweb.duncit.com/club/lucknow-sketchers Team Duncit',
  },
  USER_CLUB_POD_UPDATE: {
    // MARKETING: it invites followers to book; Meta treats that as promotional.
    category: 'MARKETING',
    language: 'English',
    body:
      'Hi {{1}}, people from {{2}} are booking {{3}} on {{4}}. Only {{5}} spots are left. ' +
      'Book yours before it fills up: {{6}} Team Duncit',
    sample:
      'Hi Aarav, people from Lucknow Sketchers are booking Sunday Sketch Walk on 25 Aug 2026. Only 4 spots are left. ' +
      'Book yours before it fills up: https://mweb.duncit.com/club/lucknow-sketchers/pod/sunday-sketch-walk Team Duncit',
    header: 'IMAGE',
  },
  USER_CLUB_MESSAGE: {
    // UTILITY: a club the person follows telling them about its own plans (a change, a meetup
    // note). The fixed words around the update keep it a real template, not free text.
    category: 'UTILITY',
    language: 'English',
    body:
      'Hi {{1}}, here is an update from {{2}}, a club you follow on Duncit: {{3}}. ' +
      'See the details here: {{4}} Team Duncit',
    sample:
      'Hi Aarav, here is an update from Lucknow Sketchers, a club you follow on Duncit: this Sunday we meet at Gate 2 of Ambedkar Park. ' +
      'See the details here: https://mweb.duncit.com/club/lucknow-sketchers Team Duncit',
  },
  USER_BACKOUT_CONFIRMED: {
    // UTILITY: it confirms a change the person just made to their own booking.
    category: 'UTILITY',
    language: 'English',
    body:
      'Hi {{1}}, your spot at {{2}} on {{3}} has been released as you asked. ' +
      'If a refund is due, we will message you once it is processed. Pod details: {{4}} Team Duncit',
    sample:
      'Hi Aarav, your spot at Sunday Sketch Walk on 25 Aug 2026 has been released as you asked. ' +
      'If a refund is due, we will message you once it is processed. Pod details: https://mweb.duncit.com/club/lucknow-sketchers/pod/sunday-sketch-walk Team Duncit',
  },
  USER_CONTACT_CHANGED: {
    category: 'UTILITY',
    language: 'English',
    body:
      'Hi {{1}}, the {{2}} on your Duncit account was just changed. If this was you, there is nothing to do. ' +
      'If it was not you, contact us right away: {{3}} Team Duncit',
    sample:
      'Hi Aarav, the phone number on your Duncit account was just changed. If this was you, there is nothing to do. ' +
      'If it was not you, contact us right away: https://duncit.com/contact Team Duncit',
  },
  POD_SHOP_ORDER_SHIPPED: {
    category: 'UTILITY',
    language: 'English',
    body:
      'Hi {{1}}, your Duncit order {{2}} has been shipped with {{3}} and is on its way to you. ' +
      'Track it from your orders: {{4}} Team Duncit',
    sample:
      'Hi Aarav, your Duncit order DUN-ORD-1042 has been shipped with Delhivery and is on its way to you. ' +
      'Track it from your orders: https://mweb.duncit.com/orders Team Duncit',
  },
  POD_SHOP_ORDER_OUT_FOR_DELIVERY: {
    category: 'UTILITY',
    language: 'English',
    body:
      'Hi {{1}}, your Duncit order {{2}} is out for delivery today. ' +
      'Please keep your phone close in case the courier calls. Your orders: {{3}} Team Duncit',
    sample:
      'Hi Aarav, your Duncit order DUN-ORD-1042 is out for delivery today. ' +
      'Please keep your phone close in case the courier calls. Your orders: https://mweb.duncit.com/orders Team Duncit',
  },
  POD_SHOP_ORDER_DELIVERED: {
    category: 'UTILITY',
    language: 'English',
    body:
      'Hi {{1}}, your Duncit order {{2}} has been delivered. ' +
      'If anything is missing or not right, you can raise it from your orders: {{3}} Team Duncit',
    sample:
      'Hi Aarav, your Duncit order DUN-ORD-1042 has been delivered. ' +
      'If anything is missing or not right, you can raise it from your orders: https://mweb.duncit.com/orders Team Duncit',
  },
  STORE_ORDER_DELIVERY_FAILED: {
    category: 'UTILITY',
    language: 'English',
    body:
      'Hi {{1}}, the courier could not deliver your order {{2}} today. ' +
      'Please check the delivery details and let us know when to try again: {{3}} Team Duncit',
    sample:
      'Hi Aarav, the courier could not deliver your order DUN-ORD-1042 today. ' +
      'Please check the delivery details and let us know when to try again: https://ecomm.duncit.com/orders/DUN-ORD-1042 Team Duncit',
  },
  HOST_POD_AUTO_CANCELLED: {
    category: 'UTILITY',
    language: 'English',
    body:
      'Hi {{1}}, your pod {{2}} on {{3}} at {{4}} has been cancelled automatically because the bookings could not cover its costs. ' +
      'All {{5}} booked guests are being refunded in full. You can create a new pod any time. Team Duncit',
    sample:
      'Hi Meera, your pod Sunday Badminton Doubles on 24 Aug 2026 at 07:00 AM has been cancelled automatically because the bookings could not cover its costs. ' +
      'All 4 booked guests are being refunded in full. You can create a new pod any time. Team Duncit',
  },
  VENUE_POD_CANCELLED: {
    category: 'UTILITY',
    language: 'English',
    body:
      'Hi {{1}}, the pod {{2}} booked at your venue on {{3}} at {{4}} has been cancelled by {{5}}. ' +
      'The space you set aside for it is free again. Team Duncit',
    sample:
      'Hi Rohan, the pod Sunday Badminton Doubles booked at your venue on 24 Aug 2026 at 07:00 AM has been cancelled by the host. ' +
      'The space you set aside for it is free again. Team Duncit',
  },
  CLUB_ADMIN_POD_CANCELLED: {
    category: 'UTILITY',
    language: 'English',
    body:
      'Hi {{1}}, the pod {{2}} in your club on {{3}} at {{4}} has been cancelled by {{5}}. ' +
      'Its guests have been told and their refunds are on the way. Team Duncit',
    sample:
      'Hi Kabir, the pod Sunday Badminton Doubles in your club on 24 Aug 2026 at 07:00 AM has been cancelled by the venue. ' +
      'Its guests have been told and their refunds are on the way. Team Duncit',
  },
  VENUE_POD_REMINDER: {
    category: 'UTILITY',
    language: 'English',
    body:
      'Hi {{1}}, a reminder that {{2}} is booked at your venue on {{3}} at {{4}}. ' +
      'Guests booked so far: {{5}}. Your host will be {{6}}. Please have the space ready. Team Duncit',
    sample:
      'Hi Rohan, a reminder that Sunday Badminton Doubles is booked at your venue on 24 Aug 2026 at 07:00 AM. ' +
      'Guests booked so far: 12. Your host will be Meera N. Please have the space ready. Team Duncit',
  },
  ECOMM_NEW_ORDER: {
    category: 'UTILITY',
    language: 'English',
    body:
      'Hi {{1}}, you have a new Duncit order {{2}} to pack: {{3}}. ' +
      'Open the order and get it ready for pickup: {{4}} Team Duncit',
    sample:
      'Hi Kavya, you have a new Duncit order DUN-ORD-1042 to pack: 2 x Tug Rope, 1 x Ball. ' +
      'Open the order and get it ready for pickup: https://partners-app.duncit.com/ecomm-brand/orders/66f0a1 Team Duncit',
  },
  HOST_PAYMENT_REJECTED: {
    category: 'UTILITY',
    language: 'English',
    body:
      'Hi {{1}}, your payout for {{2}} of {{3}} was not approved by our Finance team. ' +
      'Reason: {{4}}. Nothing has been credited for it. Reply here or contact support if you think this is wrong. Team Duncit',
    sample:
      'Hi Meera, your payout for Sunday Badminton Doubles of Rs 2400.00 was not approved by our Finance team. ' +
      'Reason: The venue bill does not match the booking. Nothing has been credited for it. Reply here or contact support if you think this is wrong. Team Duncit',
  },
  HOST_BANK_DETAILS_CHANGED: {
    category: 'UTILITY',
    language: 'English',
    body:
      'Hi {{1}}, the account your Duncit payouts are sent to was just changed to {{2}}. ' +
      'If this was you, there is nothing to do. If it was not you, contact us right away: {{3}} Team Duncit',
    sample:
      'Hi Meera, the account your Duncit payouts are sent to was just changed to XXXXXX4321. ' +
      'If this was you, there is nothing to do. If it was not you, contact us right away: https://duncit.com/contact Team Duncit',
  },
  HOST_ONBOARDING_REMINDER: {
    category: 'UTILITY',
    language: 'English',
    body:
      'Hi {{1}}, a reminder of your Duncit onboarding call on {{2}} at {{3}}. ' +
      'Meeting link: {{4}} Please join a couple of minutes early. Team Duncit',
    sample:
      'Hi Meera, a reminder of your Duncit onboarding call on 24 Aug 2026 at 11:30 AM. ' +
      'Meeting link: https://meet.google.com/abc-defg-hij Please join a couple of minutes early. Team Duncit',
  },
  HOST_POD_REMINDER: {
    category: 'UTILITY',
    language: 'English',
    body:
      'Hi {{1}}, a reminder that you are hosting {{2}} on {{3}} at {{4}}. ' +
      'Guests booked so far: {{5}}. Open the pod to check guests in at the door: {{6}} Team Duncit',
    sample:
      'Hi Meera, a reminder that you are hosting Sunday Badminton Doubles on 24 Aug 2026 at 07:00 AM. ' +
      'Guests booked so far: 12. Open the pod to check guests in at the door: https://mweb.duncit.com/club/sunset-club/pod/sunday-badminton Team Duncit',
  },
  USER_CHECKOUT_PENDING: {
    // MARKETING: a nudge to finish something the person chose not to finish.
    // Meta treats an abandoned checkout as marketing, and so do we: it only
    // reaches people who have not switched marketing off.
    category: 'MARKETING',
    language: 'English',
    body:
      'Hi {{1}}, you started booking {{2}} on {{3}} but did not finish. ' +
      'Spots are still open if you would like to join: {{4}} Reply STOP to stop these messages. Team Duncit',
    sample:
      'Hi Aarav, you started booking Sunday Badminton Doubles on 24 Aug 2026, 07:00 AM but did not finish. ' +
      'Spots are still open if you would like to join: https://mweb.duncit.com/club/sunset-club/pod/sunday-badminton Reply STOP to stop these messages. Team Duncit',
  },
  USER_GIFT_CARD_RECEIVED: {
    category: 'UTILITY',
    language: 'English',
    body:
      'Hi {{1}}, {{2}} has sent you a Duncit gift card worth {{3}}. ' +
      'Open it here to add it to your account: {{4}} Team Duncit',
    sample:
      'Hi Aarav, Priya has sent you a Duncit gift card worth Rs 500.00. ' +
      'Open it here to add it to your account: https://mweb.duncit.com/gift-card/GC-7H2K-9QXA Team Duncit',
  },
  GIFT_CARD_ORDER_CONFIRMED: {
    category: 'UTILITY',
    language: 'English',
    body:
      'Hi {{1}}, your Duncit gift card order {{2}} is confirmed and we have received {{3}}. ' +
      'Track it here: {{4}} Team Duncit',
    sample:
      'Hi Aarav, your Duncit gift card order GC-7H2K9QXAMB is confirmed and we have received Rs 1,049.00. ' +
      'Track it here: https://mweb.duncit.com/gift-cards/orders/GC-7H2K9QXAMB Team Duncit',
  },
  GIFT_CARD_ORDER_SHIPPED: {
    category: 'UTILITY',
    language: 'English',
    body:
      'Hi {{1}}, your gift card order {{2}} is on its way with {{3}} (tracking no. {{4}}). ' +
      'Track it here: {{5}} Team Duncit',
    sample:
      'Hi Aarav, your gift card order GC-7H2K9QXAMB is on its way with Delhivery (tracking no. 1234567890123). ' +
      'Track it here: https://mweb.duncit.com/gift-cards/orders/GC-7H2K9QXAMB Team Duncit',
  },
  GIFT_CARD_ORDER_OUT_FOR_DELIVERY: {
    category: 'UTILITY',
    language: 'English',
    body: 'Hi {{1}}, your gift card order {{2}} is out for delivery today. Track it here: {{3}} Team Duncit',
    sample:
      'Hi Aarav, your gift card order GC-7H2K9QXAMB is out for delivery today. ' +
      'Track it here: https://mweb.duncit.com/gift-cards/orders/GC-7H2K9QXAMB Team Duncit',
  },
  GIFT_CARD_ORDER_DELIVERY_FAILED: {
    category: 'UTILITY',
    language: 'English',
    body:
      'Hi {{1}}, the courier could not deliver your gift card order {{2}}. ' +
      'They will try again — details here: {{3}} Team Duncit',
    sample:
      'Hi Aarav, the courier could not deliver your gift card order GC-7H2K9QXAMB. ' +
      'They will try again — details here: https://mweb.duncit.com/gift-cards/orders/GC-7H2K9QXAMB Team Duncit',
  },
  GIFT_CARD_ORDER_DELIVERED: {
    category: 'UTILITY',
    language: 'English',
    body: 'Hi {{1}}, your gift card order {{2}} has been delivered. View it here: {{3}} Team Duncit',
    sample:
      'Hi Aarav, your gift card order GC-7H2K9QXAMB has been delivered. ' +
      'View it here: https://mweb.duncit.com/gift-cards/orders/GC-7H2K9QXAMB Team Duncit',
  },
  ECOMM_PRODUCT_DECLINED: {
    category: 'UTILITY',
    language: 'English',
    body:
      'Hi {{1}}, your product {{2}} for {{3}} was not approved at review. ' +
      'Reason: {{4}}. You can update the listing and submit it again from the Partners console. Team Duncit',
    sample:
      'Hi Kavya, your product Tug Rope Large for Pawsome was not approved at review. ' +
      'Reason: The product photos are blurred. You can update the listing and submit it again from the Partners console. Team Duncit',
  },
  WITHDRAWAL_APPROVED: {
    category: 'UTILITY',
    language: 'English',
    body:
      'Hi {{1}}, your Duncit withdrawal of {{2}} was approved. Payment status: {{3}}. ' +
      'We will message you again once the money reaches your bank account. Team Duncit',
    sample:
      'Hi Meera, your Duncit withdrawal of Rs 2500.00 was approved. Payment status: Processing. ' +
      'We will message you again once the money reaches your bank account. Team Duncit',
  },
  WITHDRAWAL_PARTIALLY_APPROVED: {
    category: 'UTILITY',
    language: 'English',
    body:
      'Hi {{1}}, you asked to withdraw {{2}} and we approved {{3}}. Reason: {{4}}. ' +
      'The rest has gone back to your Duncit wallet. Team Duncit',
    sample:
      'Hi Meera, you asked to withdraw Rs 2500.00 and we approved Rs 1800.00. Reason: Part of the balance is on hold for a pending refund. ' +
      'The rest has gone back to your Duncit wallet. Team Duncit',
  },
  WITHDRAWAL_REJECTED: {
    category: 'UTILITY',
    language: 'English',
    body:
      'Hi {{1}}, your Duncit withdrawal of {{2}} was not approved. Reason: {{3}}. ' +
      'The full amount has gone back to your wallet. Team Duncit',
    sample:
      'Hi Meera, your Duncit withdrawal of Rs 2500.00 was not approved. Reason: The bank details need to be checked. ' +
      'The full amount has gone back to your wallet. Team Duncit',
  },
  WITHDRAWAL_PAID: {
    category: 'UTILITY',
    language: 'English',
    body:
      'Hi {{1}}, your Duncit withdrawal of {{2}} has been paid to your bank account. ' +
      'Transaction reference: {{3}}. Team Duncit',
    sample:
      'Hi Meera, your Duncit withdrawal of Rs 2500.00 has been paid to your bank account. ' +
      'Transaction reference: 412345678901. Team Duncit',
  },
  SEND_MONEY_PAID: {
    category: 'UTILITY',
    language: 'English',
    body:
      'Hi {{1}}, Duncit has sent you {{2}} for: {{3}}. ' +
      'Transaction reference: {{4}}. Team Duncit',
    sample:
      'Hi Meera, Duncit has sent you Rs 15000.00 for: October salary. ' +
      'Transaction reference: 412345678901. Team Duncit',
  },
  VENUE_RENTAL_BOOKED: {
    category: 'UTILITY',
    language: 'English',
    body:
      'Hi {{1}}, a guest has booked these items from your venue: {{2}}. Pod: {{3}} on {{4}}. ' +
      'Booked by: {{5}}. Reference: {{6}}. Please have them ready to hand over at the pod. ' +
      'View rented items: {{7}} Team Duncit',
    sample:
      'Hi Rohan, a guest has booked these items from your venue: UNO Cards × 1, Chess set × 2. Pod: Sunday Chess Meetup on 29 Nov 2026, 07:30 PM. ' +
      'Booked by: Aarav Mehta. Reference: DPAY-MI4K2Z1A9F3C21B7. Please have them ready to hand over at the pod. ' +
      'View rented items: https://partners-app.duncit.com/venues/rented-items Team Duncit',
  },
  USER_RENTAL_BOOKED: {
    category: 'UTILITY',
    language: 'English',
    body:
      'Hi {{1}}, your rented items are booked: {{2}}. Pod: {{3}} on {{4}} at {{5}}. ' +
      'Amount paid: {{6}}, including any refundable deposit. The venue hands the items over at the pod. ' +
      'View your rented items: {{7}} Team Duncit',
    sample:
      'Hi Aarav, your rented items are booked: UNO Cards × 1, Chess set × 2. Pod: Sunday Chess Meetup on 29 Nov 2026, 07:30 PM at The Board Room Cafe. ' +
      'Amount paid: Rs 650.00, including any refundable deposit. The venue hands the items over at the pod. ' +
      'View your rented items: https://mweb.duncit.com/rented-items Team Duncit',
  },
  VENUE_RENTAL_CANCELLED: {
    category: 'UTILITY',
    language: 'English',
    body:
      'Hi {{1}}, these rented items are no longer needed: {{2}}. Pod: {{3}} on {{4}}. Reason: {{5}}. ' +
      'Please do not hand them out for this pod. View rented items: {{6}} Team Duncit',
    sample:
      'Hi Rohan, these rented items are no longer needed: UNO Cards × 1. Pod: Sunday Chess Meetup on 29 Nov 2026, 07:30 PM. Reason: The guest left the pod. ' +
      'Please do not hand them out for this pod. View rented items: https://partners-app.duncit.com/venues/rented-items Team Duncit',
  },
  USER_RENTAL_CANCELLED: {
    category: 'UTILITY',
    language: 'English',
    body:
      'Hi {{1}}, your rented items were cancelled: {{2}}. Pod: {{3}}. Reason: {{4}}. ' +
      'A refund of {{5}} is on its way to your original payment method. View your rented items: {{6}} Team Duncit',
    sample:
      'Hi Aarav, your rented items were cancelled: UNO Cards × 1. Pod: Sunday Chess Meetup. Reason: The pod was cancelled. ' +
      'A refund of Rs 350.00 is on its way to your original payment method. View your rented items: https://mweb.duncit.com/rented-items Team Duncit',
  },
  USER_RENTAL_RETURNED: {
    category: 'UTILITY',
    language: 'English',
    body:
      'Hi {{1}}, the return of your rented item {{2}} for {{3}} has been recorded: {{4}}. ' +
      'Your deposit refund of {{5}} is on its way to your original payment method. View your rented items: {{6}} Team Duncit',
    sample:
      'Hi Aarav, the return of your rented item UNO Cards × 1 for Sunday Chess Meetup has been recorded: Returned in good shape. ' +
      'Your deposit refund of Rs 200.00 is on its way to your original payment method. View your rented items: https://mweb.duncit.com/rented-items Team Duncit',
  },
  USER_RENTAL_REFUND_DELAYED: {
    category: 'UTILITY',
    language: 'English',
    body:
      'Hi {{1}}, your refund of {{2}} for {{3}} rented for {{4}} is taking longer than usual. ' +
      'Our Finance team is looking into it and will send it again, so nothing is needed from you. View your rented items: {{5}} Team Duncit',
    sample:
      'Hi Aarav, your refund of Rs 200.00 for UNO Cards × 1 rented for Sunday Chess Meetup is taking longer than usual. ' +
      'Our Finance team is looking into it and will send it again, so nothing is needed from you. View your rented items: https://mweb.duncit.com/rented-items Team Duncit',
  },
  /* Loyalty's commission offers. MARKETING: a promotion, whoever it goes to. */
  HOST_COMMISSION_OFFER: {
    category: 'MARKETING',
    language: 'English',
    body:
      'Hi {{1}}, you have a Duncit offer: {{2}}. {{3}} on {{4}}. ' +
      'It starts {{5}} and ends {{6}}, and is applied on its own when you create a pod. ' +
      'Create your pod here: {{7}} Team Duncit',
    sample:
      'Hi Rohit Sharma, you have a Duncit offer: Diwali zero commission. No Duncit platform fee and host commission on your next 5 pods. ' +
      'It starts 1 Dec 2026, 12:00 AM and ends 31 Dec 2026, 11:59 PM, and is applied on its own when you create a pod. ' +
      'Create your pod here: https://mweb.duncit.com/create-pod Team Duncit',
  },
  VENUE_COMMISSION_OFFER: {
    category: 'MARKETING',
    language: 'English',
    body:
      'Hi {{1}}, your venue {{2}} has a Duncit offer: {{3}}. {{4}} on {{5}}. ' +
      'It starts {{6}} and ends {{7}}, and is applied on its own when a host creates a pod there. ' +
      'Open your Venue Studio: {{8}} Team Duncit',
    sample:
      'Hi Meera Nair, your venue Sector 62 Sports Arena has a Duncit offer: Diwali zero commission. No Duncit venue commission on the next 5 pods at your venue. ' +
      'It starts 1 Dec 2026, 12:00 AM and ends 31 Dec 2026, 11:59 PM, and is applied on its own when a host creates a pod there. ' +
      'Open your Venue Studio: https://mweb.duncit.com/venues/manage Team Duncit',
  },
  /**
   * The signed terms of a booking, one copy per side, with the PDF as the
   * document header. UTILITY: only the host and the venue of that booking get it.
   */
  HOST_VENUE_AGREEMENT: {
    header: 'FILE',
    category: 'UTILITY',
    language: 'English',
    body:
      'Hi {{1}}, your booking is agreed. Pod: {{2}}. Venue: {{3}}. Date: {{4}}. Time: {{5}}. ' +
      'Agreement number: {{6}}. Your payout as the host: {{7}}. ' +
      'Your copy of the agreement is attached, and you can also open it here: {{8}} — Team Duncit',
    sample:
      'Hi Rohit Sharma, your booking is agreed. Pod: Sunday Badminton Doubles. Venue: Sector 62 Sports Arena. Date: 3 Jan 2027. Time: 06:00 PM – 08:00 PM. ' +
      'Agreement number: AGR-20270103-DD44EE55. Your payout as the host: ₹916 – ₹2,136. ' +
      'Your copy of the agreement is attached, and you can also open it here: https://server.duncit.com/agreements/66f0a1/agreement.pdf — Team Duncit',
  },
  VENUE_BOOKING_AGREEMENT: {
    header: 'FILE',
    category: 'UTILITY',
    language: 'English',
    body:
      'Hi {{1}}, a booking at your venue is agreed. Pod: {{2}}. Venue: {{3}}. Date: {{4}}. Time: {{5}}. ' +
      'Agreement number: {{6}}. Your payout as the venue: {{7}}. ' +
      'Your copy of the agreement is attached, and you can also open it here: {{8}} — Team Duncit',
    sample:
      'Hi Meera Nair, a booking at your venue is agreed. Pod: Sunday Badminton Doubles. Venue: Sector 62 Sports Arena. Date: 3 Jan 2027. Time: 06:00 PM – 08:00 PM. ' +
      'Agreement number: AGR-20270103-DD44EE55. Your payout as the venue: ₹1,200 – ₹2,400. ' +
      'Your copy of the agreement is attached, and you can also open it here: https://server.duncit.com/agreements/66f0a1/agreement.pdf — Team Duncit',
  },
};

/** Highest `{{n}}` in a body — what the registry's param count has to equal. */
export function draftParamCount(body: string): number {
  const numbers = [...body.matchAll(/\{\{(\d+)\}\}/g)].map((match) => Number(match[1]));
  return numbers.length > 0 ? Math.max(...numbers) : 0;
}
