import type { OnboardingScope } from './onboardingIntegration.constants';

/**
 * The Onboarding API's documentation, kept beside the router it describes.
 * The Onboarding portal, the Developers portal and MCP all render THIS list,
 * so the docs a partner reads are the endpoints the server really serves.
 * Only the public onboarding surface is here — no internal admin operation is
 * reachable through an API key.
 */

export const ONBOARDING_API_BASE = '/onboarding-api/v1';

export interface ApiParam {
  name: string;
  in: 'query' | 'body';
  type: string;
  required: boolean;
  description: string;
}

export interface ApiEndpoint {
  id: string;
  group: 'CONFIG' | 'AVAILABILITY' | 'APPLICANT' | 'MEETING';
  method: 'GET' | 'POST';
  path: string;
  summary: string;
  scope: OnboardingScope;
  /** What, besides the key, proves the caller may act: nothing for config, the applicant's email code for their own data. */
  applicant_proof: 'NONE' | 'EMAIL_CODE';
  params: ApiParam[];
  request_example: string;
  response_example: string;
  /** Read-only endpoints run from the portal's Test API; writes need a real applicant's code. */
  testable: boolean;
}

const json = (value: unknown) => JSON.stringify(value, null, 2);
const kindParam = (where: 'query' | 'body'): ApiParam => ({
  name: 'kind',
  in: where,
  type: 'HOST | VENUE | ECOMM | CLUB_ADMIN | FREELANCER',
  required: true,
  description: 'The onboarding type.',
});
const tokenParam: ApiParam = { name: 'email_token', in: 'body', type: 'string', required: true, description: 'The grant from POST /applicants/email-code/verify.' };
const STATUS_EXAMPLE = {
  meeting_id: '665f1c…',
  request_no: 'DUN-HOST-000123',
  kind: 'HOST',
  kind_label: 'Host',
  status: 'SCHEDULED',
  approval_status: 'NONE',
  source: 'API',
  slot_at: '2026-12-09T05:30:00.000Z',
  slot_date: '9 Dec 2026',
  slot_time: '11:00 am',
  meeting_link: 'https://meet.google.com/…',
  cancel_reason: null,
  reschedule_count: 0,
};

export const ONBOARDING_API_CATALOGUE: readonly ApiEndpoint[] = [
  {
    id: 'types',
    group: 'CONFIG',
    method: 'GET',
    path: '/types',
    summary: 'Onboarding types offered (Host, Venue, E-commerce Brand, Club Admin, Freelancer).',
    scope: 'onboarding:config:read',
    applicant_proof: 'NONE',
    params: [],
    request_example: '',
    response_example: json({ types: [{ kind: 'HOST', label: 'Host' }] }),
    testable: true,
  },
  {
    id: 'categories',
    group: 'CONFIG',
    method: 'GET',
    path: '/categories',
    summary: 'One level of the category taxonomy: super categories, or the children of parent_id.',
    scope: 'onboarding:config:read',
    applicant_proof: 'NONE',
    params: [{ name: 'parent_id', in: 'query', type: 'string', required: false, description: 'Leave out for super categories.' }],
    request_example: '',
    response_example: json({ categories: [{ id: '64a…', name: 'Fitness', slug: 'fitness', level: 'SUPER', parent_id: null }] }),
    testable: true,
  },
  {
    id: 'survey',
    group: 'CONFIG',
    method: 'GET',
    path: '/survey',
    summary: 'The introduction survey for a type and category — the same one the website shows.',
    scope: 'onboarding:config:read',
    applicant_proof: 'NONE',
    params: [
      kindParam('query'),
      { name: 'super_category_id', in: 'query', type: 'string', required: false, description: 'Chosen super category.' },
      { name: 'category_id', in: 'query', type: 'string', required: false, description: 'Chosen category.' },
      { name: 'sub_category_id', in: 'query', type: 'string', required: false, description: 'Chosen sub category.' },
    ],
    request_example: '',
    response_example: json({ survey: { id: '66b…', title: 'Host introduction', questions: [{ qid: 'q1', type: 'MCQ', label: 'Have you hosted before?', required: true, multi: false, options: ['Yes', 'No'] }] } }),
    testable: true,
  },
  {
    id: 'settings',
    group: 'AVAILABILITY',
    method: 'GET',
    path: '/settings',
    summary: 'Working days, working hours, slot length, booking horizon, timezone and holidays.',
    scope: 'onboarding:availability:read',
    applicant_proof: 'NONE',
    params: [],
    request_example: '',
    response_example: json({
      availability: { week_days: [1, 2, 3, 4, 5], start_time: '10:00', end_time: '19:00', slot_minutes: 30, horizon_days: 14, timezone_offset_minutes: 330 },
      holidays: [{ date: '2026-12-25', name: 'Christmas', type: 'PUBLIC_HOLIDAY' }],
    }),
    testable: true,
  },
  {
    id: 'dates',
    group: 'AVAILABILITY',
    method: 'GET',
    path: '/dates',
    summary: 'Days with at least one free slot. Holidays, past and booked slots are excluded.',
    scope: 'onboarding:availability:read',
    applicant_proof: 'NONE',
    params: [kindParam('query')],
    request_example: '',
    response_example: json({ dates: [{ date: '2026-12-09', label: '9 Dec 2026', available_slots: 12 }] }),
    testable: true,
  },
  {
    id: 'slots',
    group: 'AVAILABILITY',
    method: 'GET',
    path: '/slots',
    summary: 'Free slots on one day.',
    scope: 'onboarding:availability:read',
    applicant_proof: 'NONE',
    params: [kindParam('query'), { name: 'date', in: 'query', type: 'YYYY-MM-DD', required: true, description: 'A date from GET /dates.' }],
    request_example: '',
    response_example: json({ slots: [{ start_at: '2026-12-09T05:30:00.000Z', end_at: '2026-12-09T06:00:00.000Z', date: '2026-12-09', time: '11:00 am' }] }),
    testable: true,
  },
  {
    id: 'email_code',
    group: 'APPLICANT',
    method: 'POST',
    path: '/applicants/email-code',
    summary: 'Emails the applicant a 6-digit code. Every booking, status check, reschedule and cancel needs it.',
    scope: 'onboarding:applicant:write',
    applicant_proof: 'NONE',
    params: [
      { name: 'name', in: 'body', type: 'string', required: true, description: 'Applicant full name.' },
      { name: 'email', in: 'body', type: 'string', required: true, description: 'Applicant email.' },
    ],
    request_example: json({ name: 'Asha Verma', email: 'asha@example.com' }),
    response_example: json({ expires_at: '2026-12-07T10:10:00.000Z', resend_after_seconds: 60, expires_in_minutes: 10, sent: true }),
    testable: false,
  },
  {
    id: 'email_verify',
    group: 'APPLICANT',
    method: 'POST',
    path: '/applicants/email-code/verify',
    summary: 'Checks the code and returns the one-time email_token.',
    scope: 'onboarding:applicant:write',
    applicant_proof: 'NONE',
    params: [
      { name: 'email', in: 'body', type: 'string', required: true, description: 'The same email.' },
      { name: 'code', in: 'body', type: 'string', required: true, description: 'The 6-digit code.' },
    ],
    request_example: json({ email: 'asha@example.com', code: '123456' }),
    response_example: json({ token: 'eyJ…', has_account: false }),
    testable: false,
  },
  {
    id: 'book',
    group: 'MEETING',
    method: 'POST',
    path: '/meetings',
    summary: 'Registers the applicant and books the onboarding meeting in one step. Refuses taken slots, duplicates and holidays.',
    scope: 'onboarding:meeting:write',
    applicant_proof: 'EMAIL_CODE',
    params: [
      kindParam('body'),
      tokenParam,
      { name: 'name', in: 'body', type: 'string', required: true, description: 'Applicant full name.' },
      { name: 'phone_extension', in: 'body', type: 'string', required: true, description: 'e.g. +91' },
      { name: 'phone_number', in: 'body', type: 'string', required: true, description: 'WhatsApp number.' },
      { name: 'requested_at', in: 'body', type: 'ISO 8601', required: true, description: 'A start_at from GET /slots.' },
      { name: 'survey_id', in: 'body', type: 'string', required: false, description: 'Required when GET /survey returned one.' },
      { name: 'answers', in: 'body', type: '[{ qid, value, values }]', required: false, description: 'Survey answers.' },
    ],
    request_example: json({ kind: 'HOST', email_token: 'eyJ…', name: 'Asha Verma', phone_extension: '+91', phone_number: '9876543210', requested_at: '2026-12-09T05:30:00.000Z' }),
    response_example: json({ booked_as: 'GUEST', status: STATUS_EXAMPLE }),
    testable: false,
  },
  {
    id: 'status',
    group: 'MEETING',
    method: 'POST',
    path: '/meetings/status',
    summary: "The applicant's applications: meeting status, link once confirmed, and approval or rejection.",
    scope: 'onboarding:applicant:write',
    applicant_proof: 'EMAIL_CODE',
    params: [tokenParam],
    request_example: json({ email_token: 'eyJ…' }),
    response_example: json({ applications: [STATUS_EXAMPLE] }),
    testable: false,
  },
  {
    id: 'reschedule',
    group: 'MEETING',
    method: 'POST',
    path: '/meetings/reschedule',
    summary: "Moves the applicant's upcoming meeting to another free slot.",
    scope: 'onboarding:meeting:write',
    applicant_proof: 'EMAIL_CODE',
    params: [
      tokenParam,
      kindParam('body'),
      { name: 'requested_at', in: 'body', type: 'ISO 8601', required: true, description: 'A start_at from GET /slots.' },
      { name: 'reason', in: 'body', type: 'string', required: true, description: 'Why the applicant is moving it.' },
    ],
    request_example: json({ email_token: 'eyJ…', kind: 'HOST', requested_at: '2026-12-10T06:00:00.000Z', reason: 'Travelling that day' }),
    response_example: json({ status: { ...STATUS_EXAMPLE, status: 'REQUESTED', reschedule_count: 1 } }),
    testable: false,
  },
  {
    id: 'cancel',
    group: 'MEETING',
    method: 'POST',
    path: '/meetings/cancel',
    summary: "Cancels the applicant's upcoming meeting.",
    scope: 'onboarding:meeting:write',
    applicant_proof: 'EMAIL_CODE',
    params: [tokenParam, kindParam('body'), { name: 'reason', in: 'body', type: 'string', required: true, description: 'Why the applicant is cancelling.' }],
    request_example: json({ email_token: 'eyJ…', kind: 'HOST', reason: 'Found another opportunity' }),
    response_example: json({ status: { ...STATUS_EXAMPLE, status: 'CANCELLED' } }),
    testable: false,
  },
];

export const endpointById = (id: string): ApiEndpoint | undefined => ONBOARDING_API_CATALOGUE.find((row) => row.id === id);
