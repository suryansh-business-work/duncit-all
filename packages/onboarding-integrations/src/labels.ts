import type { Translate } from './i18n';

const NS = 'onboardingIntegrations';

/** The fixed limits the server checks; the forms check them first so a mistake shows on the field. */
export const LIMITS = {
  nameMax: 80,
  rateMin: 1,
  rateMax: 600,
  rateDefault: 60,
  messageMax: 2000,
} as const;

/** The placeholders an OpenWA message may use; the server fills them per applicant. */
export const MESSAGE_PLACEHOLDERS = ['{{name}}', '{{kind}}', '{{request_no}}', '{{date}}', '{{time}}', '{{link}}', '{{reason}}'] as const;

/** `onboarding.meeting.booked` → `meeting_booked`, the bundle's key for it. */
const eventSlug = (event: string) => event.replace(/^onboarding\./, '').replaceAll('.', '_');
/** `onboarding:config:read` → `config_read`. */
const scopeSlug = (scope: string) => scope.replace(/^onboarding:/, '').replaceAll(':', '_');

/**
 * A label from the bundle, or the raw value when this build does not know it
 * yet — a newer server can add an event, a scope or a status before the portal
 * ships its copy, and the screen should still say something true.
 */
function labelOr(t: Translate, key: string, raw: string): string {
  const text = t(key);
  return text === key ? raw : text;
}

export const eventLabel = (t: Translate, event: string) => labelOr(t, `${NS}.events.${eventSlug(event)}`, event);
export const scopeLabel = (t: Translate, scope: string) => labelOr(t, `${NS}.scopes.${scopeSlug(scope)}`, scope);
export const kindLabel = (t: Translate, kind: string) => labelOr(t, `${NS}.integrations.kinds.${kind}`, kind);
export const groupLabel = (t: Translate, group: string) => labelOr(t, `${NS}.api.groups.${group}`, group);
export const deliveryStatusLabel = (t: Translate, status: string) => labelOr(t, `${NS}.deliveries.statuses.${status}`, status);
export const deliveryChannelLabel = (t: Translate, channel: string) => labelOr(t, `${NS}.deliveries.channels.${channel}`, channel);
export const checkLabel = (t: Translate, key: string) => labelOr(t, `${NS}.health.checks.${key}`, key);
export const checkStatusLabel = (t: Translate, status: string) => labelOr(t, `${NS}.health.statuses.${status}`, status);
export const logKindLabel = (t: Translate, kind: string) => labelOr(t, `${NS}.logs.kinds.${kind}`, kind);
export const logStatusLabel = (t: Translate, status: string) => labelOr(t, `${NS}.logs.statuses.${status}`, status);
export const logSourceLabel = (t: Translate, source: string) => labelOr(t, `${NS}.logs.sources.${source}`, source);

export type Tone = 'success' | 'error' | 'warning' | 'default';

const TONES: Readonly<Record<string, Tone>> = {
  SUCCESS: 'success',
  PASS: 'success',
  FAILED: 'error',
  FAIL: 'error',
  DEAD: 'error',
  PENDING: 'warning',
  RETRYING: 'warning',
  WARN: 'warning',
};

/** The chip colour for any status the layer reports; an unknown one stays neutral. */
export const statusTone = (status: string): Tone => (Object.hasOwn(TONES, status) ? TONES[status] : 'default');

export const LOG_KINDS = ['API_REQUEST', 'CALLBACK', 'WHATSAPP_IN', 'WHATSAPP_OUT', 'EMAIL', 'MEETING', 'BOT_SESSION', 'MCP_TOOL', 'DELIVERY_RECEIPT'] as const;
export const LOG_STATUSES = ['SUCCESS', 'FAILED', 'RETRYING', 'SKIPPED'] as const;
export const LOG_SOURCES = ['APP', 'WEBSITE', 'WHATSAPP', 'API', 'CRM', 'MCP'] as const;
export const DELIVERY_STATUSES = ['PENDING', 'SUCCESS', 'FAILED', 'DEAD'] as const;
export const DELIVERY_CHANNELS = ['WEBHOOK', 'OPENWA'] as const;

/** Pretty-print a JSON string for a code block; text that is not JSON shows as it is. */
export function prettyJson(text: string | null | undefined): string {
  if (!text) return '';
  try {
    return JSON.stringify(JSON.parse(text), null, 2);
  } catch {
    return text;
  }
}
