import { localizationService } from "@modules/platform/localization/localization.service";
import { UserModel } from "@modules/access/user/user.model";
import { CATALOGUE_FALLBACK } from "./catalogue/catalogue.bundle";
import { CORE_EMAIL_FALLBACK } from "./catalogue/catalogue.bundle.core";
import { LIFECYCLE_FALLBACK } from "./catalogue/catalogue.lifecycle.bundle";
import { VENUE_OFFER_EMAIL_FALLBACK } from "./catalogue/catalogue.offers";
import { VENUE_REQUEST_FALLBACK } from "./catalogue/catalogue.venueRequest";
import { HOST_VENUE_FALLBACK } from "./catalogue/catalogue.hostVenue";
import { VENUE_AGREEMENT_EMAIL_FALLBACK } from "./catalogue/catalogue.agreements";
import { HOST_PERFORMANCE_EMAIL_FALLBACK } from "./catalogue/catalogue.hostPerformance";
import { TARGETS_EMAIL_FALLBACK } from "./catalogue/catalogue.targets";
import { HR_EMAIL_FALLBACK } from "./catalogue/catalogue.hr";
import { CRM_EMAIL_FALLBACK } from "./catalogue/catalogue.crm";
import { PAYOUT_EMAIL_FALLBACK } from "./catalogue/catalogue.payouts";
import { RENTAL_EMAIL_FALLBACK } from "./catalogue/catalogue.rentals";
import { GIFT_CARD_ORDER_EMAIL_FALLBACK } from "./catalogue/catalogue.giftCardOrders";
import { COMMISSION_OFFER_EMAIL_FALLBACK } from "./catalogue/catalogue.commissionOffers";
import { AI_LIMIT_EMAIL_FALLBACK } from "./catalogue/catalogue.aiLimits";
import { TIMED_OFFER_FALLBACK } from "./catalogue/catalogue.timedOffers";
import { SLACK_ALERT_FALLBACK } from "./catalogue/catalogue.slackAlerts";
import { SURVEY_EMAIL_FALLBACK } from "./catalogue/catalogue.surveys";
import { CAREERS_EMAIL_FALLBACK } from "./catalogue/catalogue.careers";
import { VENUE_PLAN_REQUEST_EMAIL_FALLBACK } from "./catalogue/catalogue.venuePlanRequests";

/**
 * Localized copy for MJML emails (CLAUDE.md rule 38).
 *
 * Templates reference translated text as `{{t:email.<page>.<key>}}`, which is
 * substituted by the SAME applyVars pass that handles every other variable — so
 * no template or renderer had to change shape to gain languages.
 *
 * The server deliberately has no @duncit/* dependencies, so the merge is done
 * here rather than through the shared parser package; the resolution ORDER is
 * identical to it: server text -> this local fallback -> the key.
 */

/** The email surface's LOCAL FALLBACK bundle — flat, like the runtime form.
 * Add a key here AND in Admin > Localization > Translations before using it. */
export const EMAIL_FALLBACK: Record<string, string> = {
  // The catalogue's two hundred keys — the headings, paragraphs, field labels,
  // buttons and footer sentences of every email built from
  // `@services/email/catalogue`. They live in their own file only so this one
  // stays readable; the seeder and `serverTranslationSeed` read EMAIL_FALLBACK,
  // so they are shipped and seeded exactly like the keys written out below.
  ...CATALOGUE_FALLBACK,
  // The core emails' copy — codes, access, bookings, payouts, onboarding —
  // which used to be typed into `.mjml` files and so could not be translated.
  ...CORE_EMAIL_FALLBACK,
  ...LIFECYCLE_FALLBACK,
  ...VENUE_OFFER_EMAIL_FALLBACK,
  // The answer-by sentences and push copy of a booking request.
  ...VENUE_REQUEST_FALLBACK,
  // What the host of an own-venue pod is told about Duncit's review of it.
  ...HOST_VENUE_FALLBACK,
  ...VENUE_AGREEMENT_EMAIL_FALLBACK,
  ...HOST_PERFORMANCE_EMAIL_FALLBACK,
  ...TARGETS_EMAIL_FALLBACK,
  ...HR_EMAIL_FALLBACK,
  ...CRM_EMAIL_FALLBACK,
  ...PAYOUT_EMAIL_FALLBACK,
  ...RENTAL_EMAIL_FALLBACK,
  ...GIFT_CARD_ORDER_EMAIL_FALLBACK,
  ...COMMISSION_OFFER_EMAIL_FALLBACK,
  ...AI_LIMIT_EMAIL_FALLBACK,
  // The push a timed coupon offer sends.
  ...TIMED_OFFER_FALLBACK,
  ...SLACK_ALERT_FALLBACK,
  ...SURVEY_EMAIL_FALLBACK,
  ...CAREERS_EMAIL_FALLBACK,
  ...VENUE_PLAN_REQUEST_EMAIL_FALLBACK,
  "email.common.greeting": "Hi",
  "email.common.regards": "Thanks",
  "email.common.supportNote":
    "Contact support if you have any questions.",
  "email.common.footerNote": "You are receiving this because you use Duncit.",
  "email.podCalculator.title": "Pod profit report",
  "email.podCalculator.intro":
    "The report you asked for is attached as a PDF. It sets out every pod in the calculation, what each one collects, and how that splits between GST, the venue, the host and Duncit.",
  "email.podCalculator.estimateNote":
    "These are estimates from the rates saved in the calculation, produced by the same finance engine that settles real pods. It is not an invoice and settles nothing.",
  "email.podCalculator.footer":
    "You are receiving this because somebody on the Duncit finance team emailed you this report.",
  "email.podRefund.title": "Refund initiated",
  "email.podRefund.intro":
    "Your payment for the cancelled pod below has been marked for refund:",
  "email.podRefund.reason": "Reason",
  "email.podRefund.settlementNote":
    "Refunds are settled back to your original payment method.",
  "email.venueSlotRequest.title": "New slot booking request",
  "email.venueSlotRequest.intro": "wants to run their pod at",
  "email.venueSlotRequest.hold":
    "The slot is on hold and the host is waiting on you — the pod only goes live once you approve it.",
  "email.venueSlotRequest.pod": "Pod",
  "email.venueSlotRequest.slot": "Requested slot",
  "email.eventTicket.admits": "Admits",
  "email.venueSlotRequest.approve": "Approve booking",
  "email.venueSlotRequest.decline": "Decline",
  "email.venueSlotRequest.earningsNote":
    "Either button opens the request in the Partners portal, where you can see exactly what this booking earns you before you confirm.",
  "email.venueSlotRequest.freePodNotice":
    "This pod is free, so please coordinate with the host directly. The host will contact you about your charges. Please do not confirm the slot until the host has called you to discuss them or has transferred the amount.",
  "email.venueSlotRequest.reviewAll": "See all pending requests",
  "email.venueSlotRequest.footer":
    "You're receiving this because a host requested one of your venue's availability slots.",
  "email.giftCard.shopScope": "Pod Shop",
  "email.giftCard.title": "You received a gift card",
  "email.giftCard.intro": "sent you a Duncit gift card.",
  "email.giftCard.expires": "Valid until",
  "email.giftCard.redeemCta": "Redeem into Duncit Coins",
  "email.giftCard.howItWorks":
    "Tap the button (or enter the code in the app under Gift Cards > Redeem) and the full value lands in your Duncit Coins instantly. Coins pay for pod bookings and Pod Shop orders at checkout.",
  "email.giftCard.footer":
    "You're receiving this because someone bought a Duncit gift card for this address.",
  "email.grievance.title": "Grievance received",
  "email.grievance.heading": "We have your grievance",
  "email.grievance.intro":
    "Your grievance is recorded, and a copy of what you told us is below. Our Grievance Officer will give you a decision within 15 days.",
  "email.grievance.refLabel": "Your reference number",
  "email.grievance.refHint": "Quote this number in any follow-up about this grievance.",
  "email.grievance.subjectLabel": "Subject",
  "email.grievance.detailsLabel": "What you told us",
  "email.grievance.officerLabel": "Grievance Officer",
  "email.grievance.footer": "Reply to this email if you have anything to add. If you are not satisfied, you can also call the National Consumer Helpline on 1915 or use consumerhelpline.gov.in.",
  // Attendance recorded at a pod (template: attendance-marked, authored in
  // Tech > Emails > Templates — rule 28, no local MJML). A completed pod pays
  // the host on exactly who is marked, so the attendee gets their own written
  // record of the mark while there is still time to say it is wrong.
  "email.attendanceMarked.title": "Attendance marked",
  "email.attendanceMarked.body":
    "You've been marked present at the pod below. There's nothing for you to do — this is your record of it.",
  "email.attendanceMarked.podLabel": "Pod",
  "email.attendanceMarked.markedAtLabel": "Marked at",
  "email.attendanceMarked.placeLabel": "Where",
  "email.attendanceMarked.ticketLabel": "Ticket",
  "email.attendanceMarked.seatsLabel": "Admits",
  "email.attendanceMarked.cta": "View your booking",
  "email.attendanceMarked.disputeNote":
    "Your host is paid on who attended, so tell them right away if this wasn't you. Once the pod is completed the attendance can no longer be changed.",
  "email.attendanceMarked.footer":
    "You're receiving this because your attendance was recorded for a pod you joined on Duncit.",

  // The signup policy-acceptance receipt (template: policy-acceptance,
  // authored in Tech > Emails > Templates — rule 28, no local MJML).
  "email.policyAcceptance.title": "Your policy acceptance",
  "email.policyAcceptance.heading": "Thanks — that's on the record",
  "email.policyAcceptance.intro":
    "You accepted the policies below when you created your Duncit account.",
  "email.policyAcceptance.listLabel": "What you accepted",
  "email.policyAcceptance.revisit":
    "You can read any of them again whenever you like — nothing here expires, and we will ask you again if one of them changes.",
  "email.policyAcceptance.cta": "Read the policies",
  "email.policyAcceptance.footer":
    "You're receiving this because you accepted these policies when you created your Duncit account.",

  // A policy somebody already accepted has been rewritten (template:
  // policy-updated, authored in Tech > Emails > Templates — rule 28, no local
  // MJML). Category `legal`, so it cannot be unsubscribed from: telling people
  // the terms they agreed to have changed is not a marketing preference.
  "email.policyUpdated.title": "A policy you accepted has changed",
  "email.policyUpdated.heading": "We've updated a policy you accepted",
  "email.policyUpdated.intro":
    "You agreed to this policy earlier, and its wording has since changed. Nothing is required of you right now — this is so you know, and so you can read the new version whenever you like.",
  "email.policyUpdated.policyLabel": "Policy",
  "email.policyUpdated.updatedLabel": "Updated",
  "email.policyUpdated.summaryLabel": "What changed",
  "email.policyUpdated.cta": "Read the updated policy",
  "email.policyUpdated.reaccept":
    "The next time you sign in we may ask you to accept the new version. Your account and everything in it are unaffected either way.",
  "email.policyUpdated.footer":
    "You're receiving this because you accepted this policy on Duncit. Notices about policies you have agreed to cannot be switched off.",

  "email.unsubscribe.title": "Your email preferences were updated",
  "email.unsubscribe.heading": "We've updated what we send you",
  "email.unsubscribe.intro":
    "We've stopped sending some kinds of email to this address:",
  "email.unsubscribe.stillSending":
    "You will still get security codes, receipts and notices we are required to send — those cannot be switched off.",
  "email.unsubscribe.manage": "Manage your email preferences",
  "email.unsubscribe.mistake":
    "Didn't do this? Open the link above and switch anything back on. Emails already on their way may still arrive.",

  // Jump-to-Portal access decisions (templates: portal-access-approved/-declined,
  // authored in Tech > Emails > Templates — rule 28, no local MJML).
  "email.portalAccess.approvedTitle": "Your portal access is live",
  "email.portalAccess.approvedBody": "An admin approved your request. Sign in with your existing Duncit account to get started.",
  "email.portalAccess.openPortal": "Open the portal",
  "email.portalAccess.declinedTitle": "About your portal access request",
  "email.portalAccess.declinedBody": "An admin reviewed your request and didn't approve it this time. Reply to this email if you have questions.",
  "email.portalAccess.portalLabel": "Portal",

  // An account or listing was switched off or back on. These emails share one
  // shape; only the noun and the two lines of copy change.
  "email.accountStatus.brandLabel": "Brand",
  "email.accountStatus.productLabel": "Product",
  "email.accountStatus.venueLabel": "Venue",
  "email.accountStatus.hostLabel": "Host account",
  "email.accountStatus.liveHelp":
    "Nothing changed while it was paused — your listings, bookings and payouts are exactly as you left them.",
  "email.accountStatus.pausedHelp":
    "Nothing has been deleted. Reply to this email if you think this is a mistake, or if you want it switched back on.",
  "email.brandActivated.title": "Your brand is live again",
  "email.brandActivated.body":
    "Your brand and its products are visible across Duncit again — shoppers can find your storefront, and hosts can add your products to their pods.",
  "email.brandDeactivated.title": "Your brand has been deactivated",
  "email.brandDeactivated.body":
    "Your brand and its products are hidden from the Duncit marketplace for now, and no new products can be listed while it stays that way.",
  "email.productActivated.title": "Your product is live again",
  "email.productActivated.body":
    "Your product is back in the Duncit shop and in the pod product picker — shoppers can find it again, and hosts can stock it into their pods.",
  "email.productDeactivated.title": "Your product has been deactivated",
  "email.productDeactivated.body":
    "Your product is temporarily hidden from the Duncit marketplace and pod product picker. Existing orders are not affected.",
  "email.venueActivated.title": "Your venue is live again",
  "email.venueActivated.body":
    "Your venue is discoverable on Duncit again, and hosts can request your availability slots.",
  "email.venueDeactivated.title": "Your venue has been deactivated",
  "email.venueDeactivated.body":
    "Your venue is hidden from Duncit for now — it will not appear in search, and hosts cannot request your slots.",
  "email.hostActivated.title": "Your host account is live again",
  "email.hostActivated.body":
    "You can create and run pods on Duncit again, and your host profile is discoverable.",
  "email.hostDeactivated.title": "Your host account has been deactivated",
  "email.hostDeactivated.body":
    "You cannot create new pods for now, and your host profile is hidden from Duncit.",

  // The opt-out line the footer of every opt-out-able category carries.
  "email.fragment.unsubscribe": "Don't want these emails?",
  "email.fragment.unsubscribeLink": "Manage your email preferences",

  // The header/footer fragments (Tech portal > Emails > Fragments). One note
  // per category, because "why did I get this?" has a different answer for a
  // receipt than for a campaign.
  "email.fragment.help": "Need help? Write to",
  "email.fragment.rights": "All rights reserved.",
  // The store badges under every email, read out where images are off.
  "email.appDownload.ios": "Download on the App Store",
  "email.appDownload.android": "Get it on Google Play",
  "email.fragment.transactional.note":
    "This is a record of something you did on Duncit.",
  "email.fragment.authentication.note":
    "Never share this code. Duncit will never ask you for it.",
  "email.fragment.marketing.note":
    "You're receiving this because you opted in to Duncit updates.",
  "email.fragment.service.note":
    "Reply to this email and it reaches our team.",
  "email.fragment.notification.note":
    "You're receiving this because of activity on your Duncit account.",
  "email.fragment.support.note":
    "This message is part of your support conversation with Duncit.",
  "email.fragment.billing.note": "Keep this email for your records.",
  "email.fragment.legal.note":
    "This is a notice about your Duncit account that we are required to send.",
  "email.fragment.internal.note":
    "Internal Duncit message. Please do not forward it outside the team.",
  // The label beside the header's badge, naming what kind of email this is.
  "email.fragment.transactional.label": "Confirmation",
  "email.fragment.authentication.label": "Security",
  "email.fragment.marketing.label": "What's new",
  "email.fragment.service.label": "Message",
  "email.fragment.notification.label": "Update",
  "email.fragment.support.label": "Support",
  "email.fragment.billing.label": "Billing",
  "email.fragment.legal.label": "Account notice",
  "email.fragment.internal.label": "Staff only",
  // The body a new template starts from (Communications > Emails > Templates),
  // also the stand-in the Fragments page previews a header and footer around.
  "email.starter.title": "Your email heading",
  "email.starter.body":
    "Write the message here. The header above and the footer below come from this template's fragment.",
  "email.starter.note": "A closing note for anything the reader should know.",
};

const PREFIX = "t:";

/** Short TTL so a burst of emails does not re-read the catalogue per send —
 * the same shape as the brand-logo cache in email.service. */
const CATALOGUE_TTL_MS = 60_000;
const catalogueCache = new Map<string, { vars: Record<string, string>; at: number }>();

const recipientCache = new Map<string, { locale: string | null; at: number }>();

/** Test seam: forget cached catalogues and recipient languages. */
export function resetEmailTranslationCache(): void {
  catalogueCache.clear();
  recipientCache.clear();
}

/**
 * The saved language of whoever this address belongs to (`profile.locale`).
 *
 * Resolving it here — rather than threading a locale through all ~40 send
 * wrappers and their call sites — is what makes "change my language" apply to
 * email too, with no change at any call site. A non-user address (admins,
 * newsletter contacts) and an unreachable DB both yield null, i.e. the
 * platform default.
 */
export async function recipientLocale(to: string): Promise<string | null> {
  const email = to.trim().toLowerCase();
  if (!email) return null;

  const cached = recipientCache.get(email);
  if (cached && Date.now() - cached.at < CATALOGUE_TTL_MS) return cached.locale;

  let locale: string | null = null;
  try {
    const user = await UserModel.findOne({ 'auth.email': email })
      .select('profile.locale')
      .lean();
    locale = user?.profile?.locale ?? null;
  } catch {
    /* an email must not fail because the user lookup did */
  }
  recipientCache.set(email, { locale, at: Date.now() });
  return locale;
}

/**
 * Translation variables for one recipient's language, keyed `t:<key>` so they
 * drop straight into the existing `{{ }}` substitution.
 *
 * A missing or unknown locale falls back to the platform default (which
 * publicTranslations already merges), and an unreachable catalogue falls back to
 * the bundle — an email must never ship with a raw key or a blank line.
 */
export async function emailTranslationVars(
  locale?: string | null,
): Promise<Record<string, string>> {
  const requested = (locale ?? "").trim();
  const cached = catalogueCache.get(requested);
  if (cached && Date.now() - cached.at < CATALOGUE_TTL_MS) return cached.vars;

  const vars: Record<string, string> = {};
  for (const [key, value] of Object.entries(EMAIL_FALLBACK)) {
    vars[`${PREFIX}${key}`] = value;
  }

  // The ENTIRE lookup is guarded, resolving the default locale included: sending
  // an email must never fail because the localization store is unreachable — the
  // bundled copy already renders a complete message.
  try {
    const code = requested || (await localizationService.defaultLocaleCode());
    if (!code) return vars;
    const entries = await localizationService.publicTranslations(code);
    for (const entry of entries) {
      // Blank server text counts as untranslated, so the bundle keeps winning.
      if (entry.value && entry.value.trim() !== "") {
        vars[`${PREFIX}${entry.key}`] = entry.value;
      }
    }
  } catch {
    /* fall through to the bundled copy */
  }
  catalogueCache.set(requested, { vars, at: Date.now() });
  return vars;
}
