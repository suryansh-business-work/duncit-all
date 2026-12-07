import {
  API_CLIENT_DEFAULTS,
  channelValuesFrom,
  eventLabel,
  hookValuesFrom,
  isJsonObject,
  kindLabel,
  LIMITS,
  logKindLabel,
  makeApiClientSchema,
  makeCallbackHookSchema,
  makeChannelMapSchema,
  onboardingIntegrationsFallbackT as t,
  paramsTemplate,
  prettyJson,
  scopeLabel,
  statusTone,
  type ChannelSettings,
} from '@duncit/onboarding-integrations';
import { defineDemo, defineDemos } from '../types';

const SCOPES = ['onboarding:config:read', 'onboarding:availability:read', 'onboarding:applicant:write', 'onboarding:meeting:write'];
const EVENTS = ['onboarding.meeting.booked', 'onboarding.meeting.cancelled', 'onboarding.application.approved'];
const issues = (result: { success: boolean; error?: { issues: Array<{ path: PropertyKey[]; message: string }> } }) =>
  result.success ? 'valid' : (result.error?.issues ?? []).map((issue) => `${issue.path.join('.')}: ${issue.message}`);

interface ClientMock {
  name: string;
  scopes: string[];
  rate_limit_per_minute: number;
}

interface HookMock {
  name: string;
  url: string;
  events: string[];
}

interface ChannelMock {
  settings: ChannelSettings;
  switch_on: string;
  message: string;
}

interface TestApiMock {
  params: string;
}

export default defineDemos('onboarding-integrations', [
  defineDemo<ClientMock>({
    id: 'api-client',
    title: 'A partner API client: what the form accepts',
    note: 'Empty the scopes or set the rate to 601: the same message the server sends shows on the field first.',
    mock: { name: 'Partner CRM', scopes: ['onboarding:config:read'], rate_limit_per_minute: API_CLIENT_DEFAULTS.rate_limit_per_minute },
    compute: (mock) => ({
      'Form check': issues(makeApiClientSchema(t, SCOPES).safeParse(mock)),
      'Scopes in words': mock.scopes.map((scope) => scopeLabel(t, scope)),
      'Rate limit range': `${LIMITS.rateMin}–${LIMITS.rateMax} a minute`,
    }),
  }),
  defineDemo<HookMock>({
    id: 'callback-hook',
    title: 'A callback hook: https only, known events only',
    note: "Change the URL to http:// or add 'onboarding.secret.leak' to events.",
    mock: { name: 'Partner hook', url: 'https://hooks.partner.example/duncit', events: ['onboarding.meeting.booked'] },
    compute: (mock) => ({
      'Form check': issues(makeCallbackHookSchema(t, EVENTS).safeParse({ ...mock, enabled: true })),
      'Events in words': mock.events.map((event) => eventLabel(t, event)),
      'A new hook starts as': hookValuesFrom(null),
    }),
  }),
  defineDemo<ChannelMock>({
    id: 'channels',
    title: 'Event channels: OpenWA needs a number and a message',
    note: 'Clear openwa_account or the message to see what the form refuses before anything is saved.',
    mock: {
      settings: {
        openwa_account: 'acc-main',
        updated_at: null,
        events: [{ event: 'onboarding.meeting.booked', email: true, openwa: false, openwa_available: true, openwa_text: '', replaces_aisensy: true }],
      },
      switch_on: 'onboarding.meeting.booked',
      message: 'Hi {{name}}, your call is booked for {{date}} at {{time}}.',
    },
    compute: (mock) => {
      const values = channelValuesFrom(mock.settings);
      const edited = {
        ...values,
        events: values.events.map((row) => (row.event === mock.switch_on ? { ...row, openwa: true, openwa_text: mock.message } : row)),
      };
      return { 'Sent to saveOnboardingChannelSettings': edited, 'Form check': issues(makeChannelMapSchema(t).safeParse(edited)) };
    },
  }),
  defineDemo<TestApiMock>({
    id: 'test-api',
    title: 'Test API parameters and how results read',
    note: 'Type [1,2] or {oops as params: the server would refuse them too.',
    mock: { params: '{"date":"2026-12-10"}' },
    compute: (mock) => ({
      'Is one JSON object': isJsonObject(mock.params),
      'Pretty-printed': prettyJson(mock.params),
      'Template for two parameters': paramsTemplate([
        { name: 'date', in: 'query', type: 'string', required: true, description: '' },
        { name: 'kind', in: 'query', type: 'string', required: false, description: '' },
      ]),
      'Status colours': { SUCCESS: statusTone('SUCCESS'), RETRYING: statusTone('RETRYING'), DEAD: statusTone('DEAD') },
      'Names in words': { OPENWA: kindLabel(t, 'OPENWA'), WHATSAPP_OUT: logKindLabel(t, 'WHATSAPP_OUT') },
    }),
  }),
]);
