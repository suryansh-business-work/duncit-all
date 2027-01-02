/**
 * Why each API operation that is NOT an MCP tool stays out, as a class the
 * coverage report and its CI gate count (catalog/coverage.ts).
 *
 * Every reason denylist.ts, categories.ts (a whole module kept out) and Duncit
 * Lite give for leaving an operation out is filed under exactly one class here.
 * A new reason that is not filed fails coverage-gate.unit.test.ts by name, so
 * no operation can quietly stay unmapped: a person decides which class it is.
 *
 *  - SECURITY_RESTRICTED: credentials, one-time codes, signing keys, payment
 *    signatures, full bank or identity numbers, bulk personal data, and
 *    switches that would loosen what holds an AI back.
 *  - HUMAN_ONLY: something only the person themselves may do or decide —
 *    signing in or up, approving what an AI proposed, a privacy review.
 *  - SYSTEM_ONLY: reported by CI, an app, a website or a device as it happens;
 *    an agent calling it would only make the figures up.
 *  - SERVED_BY_OTHER_TOOL: covered, by a tool built for it (a curated tool
 *    that sends the picture itself, one openwa_* tool per capability, …).
 *  - OPTIONAL: could be offered later, but no business operation needs it.
 *    Whole-file reads are links now (uploads_download_file); what is left writes.
 */

export const EXPOSURE_CLASSES = ['SECURITY_RESTRICTED', 'HUMAN_ONLY', 'SYSTEM_ONLY', 'SERVED_BY_OTHER_TOOL', 'OPTIONAL'] as const;
export type ExposureClass = (typeof EXPOSURE_CLASSES)[number];

/** The reason build.ts gives for every field of a module categories.ts maps to null. */
export const MODULE_NOT_EXPOSED = 'its module is not exposed to MCP';

/** A module kept out whole is SECURITY_RESTRICTED (sign-in, OTP, captcha, secrets, API keys) unless named here. */
export const MODULE_CLASS: Readonly<Record<string, ExposureClass>> = {
  // `_ping` / `_noop`: schema placeholders.
  rootTypeDefs: 'SYSTEM_ONLY',
  // A live microphone recording from a portal chat: only the person speaking has one.
  chatVoiceTypeDefs: 'HUMAN_ONLY',
};

const REASONS_BY_CLASS: Readonly<Record<ExposureClass, readonly string[]>> = {
  SECURITY_RESTRICTED: [
    'MCP safety settings are changed in the console',
    'a gift card passcode is the value of the card',
    "asks for the person's own password to approve a delete: only that person types it, in the console",
    'acting as someone else is not delegated',
    'credentials never leave the server',
    'hands the E2E workflow its test credentials; CI only',
    'one-time codes are for the person to receive',
    'only a person lets a workflow step change data without asking',
    'passwords are set by the person',
    'paying happens in the app’s own payment sheet',
    'paying happens in the store’s own payment sheet',
    'paying happens in the table’s own payment sheet',
    'read by a screen opening a dashboard share link; the token is its key',
    'replaces a credential: only a person does that, in Speech Intelligence › Settings',
    "retired: a host's venue-offer pricing is set by Duncit staff",
    'retired: rental refunds are sent through Razorpay, never marked paid by hand',
    'returns TURN relay credentials',
    'returns a carrier calling token that can place billed calls',
    'returns a full bank account number and PAN',
    "returns payees' whole PANs: Finance downloads the file in the console",
    'returns a full bank account number and a signed link to a private bank document',
    'returns a link to a full database archive',
    'returns a new API key once: a person creates it in Onboarding › Settings › APIs & Integrations',
    'returns a new API key once: a person rotates it in Onboarding › Settings › APIs & Integrations',
    "returns a person's IP address and GPS coordinates",
    'returns a signed link to a private file',
    'returns a signed link to private payment evidence',
    'returns an iOS signing certificate',
    'returns every lead phone number at once, for the offline caller ID of the app',
    'returns everybody of a campaign with their addresses at once — a console download',
    'returns the iOS signing key and the App Store Connect key; CI only',
    'secrets never leave the server',
    "takes a payment, courier or messaging account's secret: a person enters it in the console",
    "takes the E2E test account's password: a person enters it in the Tests console",
    'service credentials stay in the Lite console',
    'takes the WhatsApp gateway key: the server mints and keeps it by itself',
    'takes the WhatsApp gateway master key: the server mints and keeps its key by itself',
    'tokens are credentials',
    'workflow safety settings are changed in the console',
  ],
  HUMAN_ONLY: [
    'a pairing code is for the person at that computer',
    'a reply goes on Google only when the venue approves it in Venue Studio',
    'a person who has seen the money records it, in the Venues console',
    'a privacy review is a human decision',
    'an upload needs the browser',
    'approving a change Ask Duncit proposed is a human decision',
    'approving a change Duncit Intel proposed is a human decision',
    'approving a video is a human decision',
    'approving an alternative verification is a human reviewer decision',
    'approving what a workflow asks is a human decision',
    'feedback is given by the guest themselves, about their own visit',
    'asked by a survey visitor for a new code to their own mailbox',
    'only a person who checked the store console confirms that Duncit CRM is private',
    'only a person who made the declaration in the Play Console records it',
    'only the person at the screen signs it in',
    'only the person may approve a connection',
    'only the person may deny a connection',
    'only the person may revoke a connection',
    'only the person signing in asks for an alternative',
    'only the person signing in completes the screen',
    'part of a screen’s sign-in page',
    'part of the consent screen',
    'part of the sign-in screen',
    'run at the venue’s counter by the person taking the money',
    'signing in and proving a contact happen in the Lite app, by the person',
    'signing in is for the person',
    'signing out is for the person',
    'signing up is for the person',
    'the venue owner connects Google in their own browser',
    'spends the code the survey visitor’s own mailbox received',
    'the emergency stop is a person’s switch',
    'the person at the screen types a share link’s password',
    'two-factor setup is for the person',
    'who may do what is decided by a person',
  ],
  SYSTEM_ONLY: [
    'a schema placeholder',
    'app plumbing for the Lite pages, not an action',
    'called by CI, not a person',
    'called by CI, not a person: a build row records what a runner produced',
    'called by CI, not a person: returns a one-shot upload ticket for a build artifact',
    'called by CI, not a person: signs the countdown widget of an iOS build',
    'called by the call recorder, not a person',
    'counted by the duncit.com survey page as a visitor opens it',
    'counted by the review page as a guest scans a review QR or presses its buttons',
    'counted by the duncit.com job page as a visitor opens it',
    'moved by a signed-in screen with its own session',
    'page views are counted by the event page itself',
    'read by a signed-in screen with its own session',
    'reported by a venue’s paired device on its own session',
    'reported by a watch page as somebody watches',
    'reported by a watch page when somebody presses play',
    'reported by a website as a visitor sees a campaign or an occasion',
    'reported by an iPhone about the countdown card it was sent',
    'reported by the AI portal as people use a prompt',
    'reported by the Duncit CRM app for a call its phone made',
    'reported by the CRM web or app about its own calling sign-in',
    'reported by the Learning player as a person watches; an agent watches nothing, so its time would be made up',
    'reported by the app as a member sees or taps a campaign',
    'reported by the apps as a person uses them',
    'reported by the store as a shopper opens a product',
    'seeding is a deploy step',
    'sent by a guest’s phone from a table’s QR sticker',
    'sent by a visitor who books a meeting on the Earn with Duncit website',
    'sent by a visitor who fills in a form on a website',
    'sent by a visitor who finishes a survey on duncit.com',
    'sent by a visitor who starts a survey on duncit.com',
    'sent by a visitor’s browser as they answer a survey on duncit.com',
    'uploaded by the Duncit CRM app from its phone',
  ],
  SERVED_BY_OTHER_TOOL: [
    'served by mcp_audit_tools, which reports the same coverage',
    'a browser upload of the Studio; an AI client sends files with uploads_upload_file',
    'asked by the Earn with Duncit website as a visitor types; staff read a person’s meetings with the onboarding_* tools',
    'called by uploads_upload_file',
    'read by a public watch page; agents read videoGenShares',
    'read by a screen through a share link; liveUsersDashboard is the tool',
    'read by the duncit.com survey page; agents read externalSurvey',
    'reported by the Reel Studio tab that renders the export; agents use requestReelExport',
    'returns short-lived CDN links; the social media tools send the pictures themselves',
    'served by one openwa_* tool per READ capability, each with its own schema',
    'served by one openwa_* tool per WRITE or DESTRUCTIVE capability, each with its own schema and confirmation',
    'served by openwa_capabilities, openwa_coverage, openwa_gaps and openwa_unsupported, a page at a time',
    'simulator_screenshot sends the picture itself',
    'what an app collects, asked by the app itself; clickstream_get_effective_config is the preview',
    'served by uploads_download_file as a private link that saves the file for 10 minutes',
    'served by strategic_export_report as a private link that saves the file for 10 minutes',
    'served by strategic_export_mapping as a private link that saves the file for 10 minutes',
  ],
  OPTIONAL: ['returns a shipping label PDF as base64 — a console download'],
};

export const REASON_CLASS: ReadonlyMap<string, ExposureClass> = new Map(
  EXPOSURE_CLASSES.flatMap((exposure) => REASONS_BY_CLASS[exposure].map((reason) => [reason, exposure] as const)),
);
