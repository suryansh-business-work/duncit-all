/**
 * How a stored Vobiz application reads in the Tech portal: URLs built from
 * the purpose registry and the base URL (or the Override), what would be sent
 * to Vobiz, and how it differs from the Vobiz copy.
 */
import { appRow, defaultAppName, desiredRemote, diffApps, hookView, purposeFromUrl, type StoredApp } from '../../telephony/telephonyApps.rows';

const BASE = 'https://staging.server.duncit.com/';
const crm: StoredApp = { _id: 'a1', purpose: 'crm_calls', name: 'duncit-staging-crm_calls' };

describe('hookView', () => {
  it('builds the URL from the registry path and the base, POST by default', () => {
    expect(hookView(crm, 'answer', BASE)).toEqual({
      path: '/vobiz/inbound/crm_calls/answer',
      method: 'POST',
      override_url: '',
      url: 'https://staging.server.duncit.com/vobiz/inbound/crm_calls/answer',
    });
  });

  it('uses the Override and its method when one is typed', () => {
    const app = { ...crm, hangup: { method: 'GET', override_url: ' https://x.example/h ' } };
    expect(hookView(app, 'hangup', BASE)).toMatchObject({ method: 'GET', override_url: 'https://x.example/h', url: 'https://x.example/h' });
  });

  it('has no path and no URL for a custom app without an Override', () => {
    expect(hookView({ ...crm, purpose: 'custom' }, 'fallback', BASE)).toEqual({ path: null, method: 'POST', override_url: '', url: '' });
  });
});

describe('desiredRemote and diffApps', () => {
  const local = desiredRemote({ ...crm, public_uri: true }, BASE);

  it('lists every field before the first push', () => {
    const changes = diffApps(local, null);
    expect(changes.map((c) => c.field)).toEqual([
      'name',
      'answer_url',
      'answer_method',
      'hangup_url',
      'hangup_method',
      'fallback_url',
      'fallback_method',
      'public_uri',
      'default_endpoint_app',
    ]);
    expect(changes.every((c) => c.remote === '')).toBe(true);
  });

  it('lists only the fields that differ from Vobiz', () => {
    const remote = { id: 'r1', ...local, publicUri: false, answer: { url: 'https://old/a', method: 'POST' as const } };
    expect(diffApps(local, remote)).toEqual([
      { field: 'answer_url', local: local.answer.url, remote: 'https://old/a' },
      { field: 'public_uri', local: 'true', remote: 'false' },
    ]);
    expect(diffApps(local, { id: 'r1', ...local })).toEqual([]);
  });
});

describe('purposeFromUrl and defaultAppName', () => {
  it('recognises this server’s inbound routes only', () => {
    expect(purposeFromUrl('https://s/vobiz/inbound/ai_calls/answer')).toBe('ai_calls');
    expect(purposeFromUrl('https://s/vobiz/inbound/inbound_support/answer/')).toBe('inbound_support');
    expect(purposeFromUrl('https://s/vobiz/inbound/crm_calls/answer')).toBe('crm_calls');
    expect(purposeFromUrl('https://s/vobiz/inbound/custom/answer')).toBeNull();
    expect(purposeFromUrl('https://s/vobiz/test-answer')).toBeNull();
  });

  it('names a new app after the environment and purpose', () => {
    expect(defaultAppName('production', 'ai_calls')).toBe('duncit-production-ai_calls');
  });
});

describe('appRow', () => {
  it('fills defaults for an unsaved purpose', () => {
    const row = appRow({ _id: null, purpose: 'ai_calls', name: 'n', stream: { enabled: true } }, BASE);
    expect(row).toMatchObject({
      id: null,
      label: 'AI calls',
      streams: true,
      remote_app_id: null,
      attached_numbers: [],
      recording_enabled: true,
      stream_enabled: true,
      ai_prompt_id: '',
      sync_status: 'never_synced',
      last_synced_at: null,
      last_synced_by: null,
      sync_message: '',
      public_uri: false,
      default_endpoint_app: false,
    });
    expect(row.changes).toHaveLength(9);
  });

  it('reads a synced app against its snapshot', () => {
    const at = new Date('2026-12-15T10:00:00Z');
    const remote = { id: 'r1', ...desiredRemote(crm, BASE) };
    const row = appRow(
      {
        ...crm,
        remote_app_id: 'r1',
        attached_numbers: ['+911'],
        recording: { enabled: false },
        stream: { enabled: true },
        ai_prompt_id: 'p1',
        sync: { status: 'in_sync', last_synced_at: at, last_synced_by: 'u1', remote_snapshot: remote, message: 'ok' },
      },
      BASE
    );
    expect(row).toMatchObject({
      id: 'a1',
      remote_app_id: 'r1',
      attached_numbers: ['+911'],
      recording_enabled: false,
      // Only an AI app streams, whatever is stored.
      stream_enabled: false,
      ai_prompt_id: 'p1',
      sync_status: 'in_sync',
      last_synced_at: '2026-12-15T10:00:00.000Z',
      last_synced_by: 'u1',
      sync_message: 'ok',
      changes: [],
    });
  });
});
