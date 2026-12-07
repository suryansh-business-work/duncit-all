import { randomUUID } from 'node:crypto';
import type { Types } from 'mongoose';
import { logs } from '@observability/log';
import { maskEmail, maskPhone } from '@modules/crm/marketing/crmAudience/crmAudience.contact';
import { OnboardingIntegrationLogModel, type LogKind, type LogStatus } from './onboardingIntegration.model';
import type { OnboardingSource } from './onboardingIntegration.constants';

/**
 * The Integration Logs writer. Everything stored is masked first: credentials,
 * codes and tokens become `[redacted]`, emails and phone numbers keep only
 * enough to recognise them. A log row is evidence for a person reading the
 * portal, never a copy of what the applicant typed.
 */

const SECRET_KEY = /secret|password|token|api[-_]?key|authorization|cookie|otp|signature|^code$/i;
const EMAIL_KEY = /e-?mail/i;
const PHONE_KEY = /phone|mobile|whatsapp|destination|contact_key|^from$|^to$/i;
const LOOKS_LIKE_EMAIL = /^[^\s@]+@[^\s@]+$/;
const EMAIL_IN_TEXT = /[\w.+-]+@[\w-]+(\.[\w-]+)+/g;
const LONG_DIGITS = /\+?\d[\d\s-]{7,}\d/g;
const SIX_DIGIT_CODE = /\b\d{6}\b/g;
const BODY_LIMIT = 4_000;
const DEPTH_LIMIT = 8;

/** Free text with every email, phone number and six-digit code masked. */
export function maskText(text: string): string {
  return text
    .replaceAll(EMAIL_IN_TEXT, (email) => maskEmail(email))
    .replaceAll(LONG_DIGITS, (digits) => maskPhone(digits))
    .replaceAll(SIX_DIGIT_CODE, '******');
}

function maskValue(key: string, value: unknown, depth: number): unknown {
  if (value === null || value === undefined || value === '') return value;
  if (SECRET_KEY.test(key)) return '[redacted]';
  if (typeof value === 'string') {
    if (EMAIL_KEY.test(key) || LOOKS_LIKE_EMAIL.test(value)) return maskEmail(value);
    if (PHONE_KEY.test(key)) return maskPhone(value);
    return maskText(value);
  }
  if (typeof value !== 'object') return value;
  if (depth >= DEPTH_LIMIT) return '[nested]';
  if (Array.isArray(value)) return value.slice(0, 50).map((item) => maskValue(key, item, depth + 1));
  const out: Record<string, unknown> = {};
  for (const [childKey, child] of Object.entries(value)) out[childKey] = maskValue(childKey, child, depth + 1);
  return out;
}

/** Any value as masked JSON, cut to a size a log drawer can show. */
export function maskForLog(value: unknown): string {
  if (value === undefined || value === null) return '';
  const masked = typeof value === 'string' ? maskText(value) : maskValue('', value, 0);
  const text = typeof masked === 'string' ? masked : JSON.stringify(masked);
  return text.length > BODY_LIMIT ? `${text.slice(0, BODY_LIMIT)}… (${text.length} characters)` : text;
}

export const newCorrelationId = (): string => randomUUID();

export interface IntegrationLogInput {
  kind: LogKind;
  status: LogStatus;
  source?: OnboardingSource | null;
  integration?: string;
  event_type?: string;
  correlation_id?: string;
  applicant_id?: string | null;
  meeting_id?: string | null;
  request_no?: string | null;
  crm_lead_id?: string | null;
  duration_ms?: number;
  retry_count?: number;
  error?: string | null;
  summary?: string;
  request?: unknown;
  response?: unknown;
  delivery_id?: Types.ObjectId | null;
}

/**
 * File one log row. Never throws: the action it describes has already happened,
 * and a bookkeeping failure must not turn a booked meeting into an error.
 */
export async function logIntegration(input: IntegrationLogInput): Promise<void> {
  try {
    await OnboardingIntegrationLogModel.create({
      kind: input.kind,
      status: input.status,
      source: input.source ?? null,
      integration: input.integration ?? '',
      event_type: input.event_type ?? '',
      correlation_id: input.correlation_id ?? '',
      applicant_id: input.applicant_id ?? '',
      meeting_id: input.meeting_id ?? '',
      request_no: input.request_no ?? '',
      crm_lead_id: input.crm_lead_id ?? '',
      duration_ms: Math.max(0, Math.round(input.duration_ms ?? 0)),
      retry_count: input.retry_count ?? 0,
      error: maskText(input.error ?? '').slice(0, 1_000),
      summary: maskText(input.summary ?? '').slice(0, 500),
      request: maskForLog(input.request),
      response: maskForLog(input.response),
      delivery_id: input.delivery_id ?? null,
    });
  } catch (error) {
    logs.server.warn('onboarding-integration', 'log', { error, kind: input.kind });
  }
}
