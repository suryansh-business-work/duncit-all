/**
 * The fixed vocabulary of the onboarding integration layer: which events exist,
 * which integrations exist, and which scopes an API credential may hold.
 *
 * None of this is business data — dates, times, slot length and availability
 * all come from the Onboarding portal's settings at request time. These lists
 * only name the contract every channel (website, WhatsApp, API, MCP) shares.
 */

/** Every onboarding event a callback hook or an OpenWA notification can follow. */
export const ONBOARDING_EVENTS = [
  'onboarding.application.created',
  'onboarding.email.verification',
  'onboarding.meeting.booked',
  'onboarding.meeting.scheduled',
  'onboarding.meeting.rescheduled',
  'onboarding.meeting.cancelled',
  'onboarding.meeting.reminder',
  'onboarding.meeting.completed',
  'onboarding.application.approved',
  'onboarding.application.rejected',
] as const;
export type OnboardingEvent = (typeof ONBOARDING_EVENTS)[number];

const EVENT_SET: ReadonlySet<string> = new Set(ONBOARDING_EVENTS);
export const isOnboardingEvent = (value: string): value is OnboardingEvent => EVENT_SET.has(value);

/**
 * Events that also carry an existing email. The email system already sends
 * these from its catalogue; the integration layer never sends a second copy.
 * `email.verification` is the code itself and is only ever emailed.
 */
export const EMAIL_EVENTS: ReadonlySet<OnboardingEvent> = new Set<OnboardingEvent>([
  'onboarding.email.verification',
  'onboarding.meeting.booked',
  'onboarding.meeting.scheduled',
  'onboarding.meeting.rescheduled',
  'onboarding.meeting.cancelled',
  'onboarding.meeting.reminder',
  'onboarding.application.rejected',
]);

/**
 * Events that may go out on OpenWA. The verification code never does: the
 * whole point of it is proving the mailbox, so it goes to the mailbox only.
 */
export const OPENWA_EVENTS: readonly OnboardingEvent[] = ONBOARDING_EVENTS.filter((event) => event !== 'onboarding.email.verification');

/**
 * The AiSensy campaign leg an OpenWA event replaces. When OpenWA is switched on
 * for one of these, the meeting service skips the AiSensy send for it, so the
 * applicant gets ONE WhatsApp message, never two.
 */
export const AISENSY_REPLACED: ReadonlySet<OnboardingEvent> = new Set<OnboardingEvent>([
  'onboarding.meeting.booked',
  // An applicant's own reschedule re-sends the AiSensy "booked" campaign for the new slot.
  'onboarding.meeting.rescheduled',
  'onboarding.meeting.scheduled',
  'onboarding.meeting.reminder',
  'onboarding.application.rejected',
]);

/** Where an onboarding application or action came from. */
export const ONBOARDING_SOURCES = ['APP', 'WEBSITE', 'WHATSAPP', 'API', 'CRM', 'MCP'] as const;
export type OnboardingSource = (typeof ONBOARDING_SOURCES)[number];

/** The built-in integrations, plus API clients created in the portal. */
export const BUILT_IN_INTEGRATIONS = ['WEBSITE', 'OPENWA', 'EMAIL', 'MCP'] as const;
export type BuiltInIntegration = (typeof BUILT_IN_INTEGRATIONS)[number];
export const INTEGRATION_KINDS = [...BUILT_IN_INTEGRATIONS, 'API_CLIENT'] as const;
export type IntegrationKind = (typeof INTEGRATION_KINDS)[number];

/**
 * What an API credential may do. Read scopes expose only public onboarding
 * configuration; applicant scopes act for ONE applicant and always need that
 * applicant's own proof (an email code), never the credential alone.
 */
export const ONBOARDING_SCOPES = ['onboarding:config:read', 'onboarding:availability:read', 'onboarding:applicant:write', 'onboarding:meeting:write'] as const;
export type OnboardingScope = (typeof ONBOARDING_SCOPES)[number];

export const MIN_RATE_LIMIT = 1;
export const MAX_RATE_LIMIT = 600;
export const DEFAULT_RATE_LIMIT = 60;

/** Callback retries: 1 m, 2 m, 4 m … capped, then the delivery is dead-lettered. */
export const MAX_DELIVERY_ATTEMPTS = 8;
export const BACKOFF_BASE_MS = 60_000;
export const BACKOFF_CAP_MS = 6 * 60 * 60_000;
export const CALLBACK_TIMEOUT_MS = 10_000;

/** Integration log rows are kept this long, then Mongo's TTL monitor drops them. */
export const LOG_RETENTION_DAYS = 180;

export const SIGNATURE_HEADER = 'x-duncit-signature';
export const EVENT_HEADER = 'x-duncit-event';
export const IDEMPOTENCY_HEADER = 'x-duncit-idempotency-key';
export const TIMESTAMP_HEADER = 'x-duncit-timestamp';
