import type { AppHook, AppRow, AppsView, NumberRow } from '../../src/pages/environment/vobiz/queries';

export const BASE = 'https://staging.server.duncit.com';

const hook = (purpose: string, name: string, over: Partial<AppHook> = {}): AppHook => {
  const path = `/vobiz/inbound/${purpose}/${name}`;
  return { path, method: 'POST', override_url: '', url: `${BASE}${path}`, ...over };
};

/** One application as telephonyApps answers it. */
export const makeApp = (purpose: string, over: Partial<AppRow> = {}): AppRow => ({
  id: `app-${purpose}`,
  purpose,
  label: purpose,
  name: `duncit-staging-${purpose}`,
  remote_app_id: `vz-${purpose}`,
  answer: hook(purpose, 'answer'),
  hangup: hook(purpose, 'hangup'),
  fallback: hook(purpose, 'fallback'),
  attached_numbers: [],
  recording_enabled: true,
  stream_enabled: false,
  ai_prompt_id: '',
  sync_status: 'in_sync',
  last_synced_at: '2026-12-14T10:00:00.000Z',
  sync_message: '',
  ...over,
});

export const CRM = makeApp('crm_calls', { label: 'CRM calls', attached_numbers: ['+911234567890', '+911234567891'] });
export const SUPPORT = makeApp('inbound_support', { label: 'Support line', id: null, remote_app_id: null, sync_status: 'never_synced', last_synced_at: null });
export const AI = makeApp('ai_calls', { label: 'AI calls', stream_enabled: true, ai_prompt_id: 'p-1', sync_status: 'drift', sync_message: 'Answer URL differs' });
export const CUSTOM = makeApp('custom', {
  label: 'Custom',
  name: 'legacy-app',
  sync_status: 'error',
  answer: { path: null, method: 'GET', override_url: 'https://old.example.com/answer', url: 'https://old.example.com/answer' },
  hangup: { path: null, method: 'GET', override_url: '', url: '' },
  fallback: { path: null, method: 'GET', override_url: '', url: '' },
});

export const appsView = (apps: AppRow[], over: Partial<AppsView> = {}): AppsView => ({ env: 'staging', base_url: BASE, apps, ...over });

export const makeNumber = (number: string, over: Partial<NumberRow> = {}): NumberRow => ({ number, remote_app_id: null, app_id: null, app_name: null, ...over });
