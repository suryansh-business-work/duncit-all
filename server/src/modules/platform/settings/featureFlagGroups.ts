import { STUDIO_APP_FLAGS } from "./studioAppFlags";
import { STUDIO_OPTION_FLAGS_BY_STUDIO, type StudioFlagStudio } from "./studioOptionFlags";
import { FLAG_GROUP, SUPPORT_FLAG } from "./featureFlagKeys";
import { VENUE_SMART_FLAGS } from "./venueSmartFlags";

export { FLAG_GROUP, SUPPORT_FLAG } from "./featureFlagKeys";

/**
 * Feature flags come in two levels. A GROUP is a top-level switch for one area
 * of the product (Support, Pods, AI …); every other system flag sits under one
 * group through `parent_key`. A child counts as on only while it AND its group
 * are on, so switching a group off turns its whole area off at once, and
 * switching it back on restores exactly the children that were on before.
 *
 * The groups are seeded ON, so introducing them changes nothing for anybody.
 */
export interface FlagSeed {
  key: string;
  name: string;
  description: string;
  enabled: boolean;
}

const group = (key: string, name: string, description: string): FlagSeed => ({
  key,
  name,
  description: `${description} Off, every feature in this group is off, whatever its own switch says; switching the group back on restores the features that were on.`,
  enabled: true,
});

/** The new group rows. E-commerce is absent: `is_product_visible` is seeded
 * with the other core flags. */
export const GROUP_FLAGS: readonly FlagSeed[] = [
  group(FLAG_GROUP.SUPPORT, "Support", "Member and partner help: tickets, callbacks, SOS, live chat, FAQs, tutorials and pod feedback in the mobile app, mobile web and the Partner app."),
  group(FLAG_GROUP.PODS, "Pods", "Creating and running pods: pod creation, Auto Pods and Pod Plans."),
  group(FLAG_GROUP.VENUES, "Venues", "Booking venues from the apps."),
  group(FLAG_GROUP.ACCOUNT, "Account & Signup", "Signing up and keeping an account: public signup and phone number verification."),
  group(FLAG_GROUP.PAYMENTS, "Payments & Wallet", "Money features members use beyond paying for a pod, such as Gift Cards."),
  group(FLAG_GROUP.ENGAGEMENT, "Engagement", "Features that bring members back: Leaderboard and Membership."),
  group(FLAG_GROUP.AI, "AI", "AI features members see, such as Ask Duncit."),
  group(FLAG_GROUP.APP, "App", "How the apps behave as apps: update prompts, maintenance banner, Tour Guide and the language switcher."),
  group(FLAG_GROUP.LEGAL, "Legal & Contracts", "The ways a partner can sign a contract: draw, type or upload."),
  group(FLAG_GROUP.ONBOARDING, "Onboarding", "How the Duncit team finds and onboards hosts, venues and communities: Strategic Onboarding, External Lead Discovery and their CRM sync."),
  group(FLAG_GROUP.STUDIO_VENUE, "Venue Studio", "Every Venue Studio option in the Partner app, mobile web and the mobile app."),
  group(FLAG_GROUP.STUDIO_HOST, "Host Studio", "Every Host Studio option in the Partner app, mobile web and the mobile app."),
  group(FLAG_GROUP.STUDIO_BRAND, "Brand Studio", "Every Brand Studio option in the Partner app, mobile web and the mobile app."),
  group(FLAG_GROUP.STUDIO_CLUB, "Club Admin Studio", "Every Club Admin Studio option in the Partner app, mobile web and the mobile app."),
];

const ON_EVERY_APP = "in the mobile app, mobile web and the Partner app";

/** Onboarding's flags. Staff tools only: no member or partner app reads them. */
export const ONBOARDING_FLAGS: readonly FlagSeed[] = [
  {
    key: "strategic_onboarding",
    name: "Strategic Onboarding",
    description:
      "Who Duncit already knows around a host, venue, creator, community or seller, from the CRM and onboarded partners, with the map, distances, scores and contacts, in the Onboarding portal, the CRM, the Duncit CRM app, User Management and MCP. Off, the pages say the feature is unavailable, the server refuses it and the scheduled updates wait.",
    enabled: true,
  },
  {
    key: "external_lead_discovery",
    name: "External Lead Discovery",
    description:
      "AI search for hosts, venues and communities that are not in Duncit yet, around an onboarded one. Needs an AI provider. Off, nothing new is searched for and scheduled searches wait; nearby mapping from the CRM keeps working.",
    enabled: true,
  },
  {
    key: "strategic_crm_sync",
    name: "Strategic CRM Sync",
    description:
      "Add qualified leads found by Strategic Onboarding to the CRM, and link each partner who finishes onboarding to their CRM lead. Off, research still runs but nothing is written to the CRM; finished onboardings are remembered and linked when it is switched back on.",
    enabled: true,
  },
];

/** Support's micro flags, seeded ON so nothing a member uses today disappears. */
export const SUPPORT_FLAGS: readonly FlagSeed[] = [
  {
    key: SUPPORT_FLAG.TICKET_OPEN,
    name: "Open a Ticket",
    description: `Let members raise a new support ticket ${ON_EVERY_APP}. Off, the New Ticket button is hidden and the server refuses new tickets. Payment tickets (raised when a payment fails) are never blocked, so a money problem always reaches support.`,
    enabled: true,
  },
  {
    key: SUPPORT_FLAG.TICKET_REOPEN,
    name: "Reopen a Ticket or Chat",
    description: `Let members reopen a resolved ticket or support chat ${ON_EVERY_APP}. Off, the Reopen button is hidden and the server refuses it for members; support staff can still reopen.`,
    enabled: true,
  },
  {
    key: SUPPORT_FLAG.TICKET_RATING,
    name: "Rate Support",
    description: `Ask members to rate a resolved ticket or support chat ${ON_EVERY_APP}. Off, the rating card is hidden and the server refuses ratings.`,
    enabled: true,
  },
  {
    key: SUPPORT_FLAG.CALLBACK_REQUEST,
    name: "Request a Callback",
    description: `Let members ask the support team to call them back ${ON_EVERY_APP}. Off, the Request Callback option is hidden and the server refuses new requests; requests already made stay on the support desk.`,
    enabled: true,
  },
  {
    key: SUPPORT_FLAG.SOS,
    name: "SOS Alert",
    description: `Show the SOS button on a live pod so a member can raise a safety alert ${ON_EVERY_APP}. Off, the button is hidden and the server refuses new SOS alerts. Turn off only with another safety channel in place.`,
    enabled: true,
  },
  {
    key: SUPPORT_FLAG.LIVE_CHAT,
    name: "Live Chat",
    description: `Let members chat with support in real time ${ON_EVERY_APP}. Off, Chat with Support is hidden and the server refuses new chats and member messages; staff can still answer and close open chats.`,
    enabled: true,
  },
  {
    key: SUPPORT_FLAG.FAQ,
    name: "FAQs",
    description: `Show the FAQs and the Ask a Question form ${ON_EVERY_APP} and on the websites. Off, the FAQ lists come back empty and new questions are refused.`,
    enabled: true,
  },
  {
    key: SUPPORT_FLAG.TUTORIALS,
    name: "Tutorials",
    description: `Show the Learnings tutorial videos ${ON_EVERY_APP}. Off, Learnings is hidden and the server refuses likes, comments, saves, ratings and downloads.`,
    enabled: true,
  },
  {
    key: SUPPORT_FLAG.POD_FEEDBACK,
    name: "Pod Feedback",
    description: `Ask members for feedback after a pod ${ON_EVERY_APP}. Off, the feedback prompt is not shown and the server refuses new feedback.`,
    enabled: true,
  },
];

const STUDIO_GROUP: Readonly<Record<StudioFlagStudio, string>> = {
  VENUE: FLAG_GROUP.STUDIO_VENUE,
  HOST: FLAG_GROUP.STUDIO_HOST,
  ECOMM: FLAG_GROUP.STUDIO_BRAND,
  CLUB: FLAG_GROUP.STUDIO_CLUB,
};

/** `app_studio_<word>_…` flags follow the same word as the studio option flags. */
const APP_STUDIO_GROUP: Readonly<Record<string, string>> = {
  venue: FLAG_GROUP.STUDIO_VENUE,
  host: FLAG_GROUP.STUDIO_HOST,
  brand: FLAG_GROUP.STUDIO_BRAND,
  club: FLAG_GROUP.STUDIO_CLUB,
};

/** The studio group of an `app_studio_<word>_…` key, or null when the word
 * names no studio (a unit test proves every seeded app flag finds one). */
export const appStudioParent = (key: string): string | null =>
  APP_STUDIO_GROUP[key.split("_")[2] ?? ""] ?? null;

const appStudioParents = STUDIO_APP_FLAGS.map((seed) => [seed.key, appStudioParent(seed.key)] as const);

/** Which group every system flag sits under. A key absent here is a group. */
export const FLAG_PARENT: Readonly<Record<string, string | null>> = {
  public_signup: FLAG_GROUP.ACCOUNT,
  phone_otp_verification: FLAG_GROUP.ACCOUNT,
  venue_booking: FLAG_GROUP.VENUES,
  pod_creation: FLAG_GROUP.PODS,
  auto_pods: FLAG_GROUP.PODS,
  pod_plans_section: FLAG_GROUP.PODS,
  gift_cards: FLAG_GROUP.PAYMENTS,
  gig_reports: FLAG_GROUP.ENGAGEMENT,
  leaderboard: FLAG_GROUP.ENGAGEMENT,
  membership: FLAG_GROUP.ENGAGEMENT,
  ask_duncit: FLAG_GROUP.AI,
  maintenance_mode: FLAG_GROUP.APP,
  force_app_update: FLAG_GROUP.APP,
  small_update_app_section: FLAG_GROUP.APP,
  tour_guide: FLAG_GROUP.APP,
  language_preference: FLAG_GROUP.APP,
  legal_sign_draw: FLAG_GROUP.LEGAL,
  legal_sign_type: FLAG_GROUP.LEGAL,
  legal_sign_upload: FLAG_GROUP.LEGAL,
  ...Object.fromEntries(ONBOARDING_FLAGS.map((seed) => [seed.key, FLAG_GROUP.ONBOARDING])),
  ...Object.fromEntries(SUPPORT_FLAGS.map((seed) => [seed.key, FLAG_GROUP.SUPPORT])),
  ...Object.fromEntries(VENUE_SMART_FLAGS.map((seed) => [seed.key, FLAG_GROUP.STUDIO_VENUE])),
  ...Object.fromEntries(appStudioParents),
  ...Object.fromEntries(
    (Object.keys(STUDIO_GROUP) as StudioFlagStudio[]).flatMap((studio) =>
      STUDIO_OPTION_FLAGS_BY_STUDIO[studio].map((seed) => [seed.key, STUDIO_GROUP[studio]]),
    ),
  ),
};

/** The group a system flag belongs to, or null for a group / an unknown key. */
export const parentOfSystemFlag = (key: string): string | null => FLAG_PARENT[key] ?? null;
