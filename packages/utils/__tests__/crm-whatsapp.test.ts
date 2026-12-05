import { describe, expect, it } from 'vitest';
import {
  WA_GROUPS_ENGINE,
  WA_MAX_ERROR_RESTARTS,
  waAccountLabel,
  waAccountOptions,
  waAccountsToStart,
  waNoneConnected,
  waAccountsView,
  waConnectionStatusView,
  waExtractionPercent,
  waExtractionView,
  waGroupsEngineReady,
  waOnGroupsEngine,
  waShouldRetryError,
  type WaAccountState,
} from '../src/crm-whatsapp';

/** The WhatsApp Lead Generator's shared rules: status words, progress and the link step's decisions. */

describe('waConnectionStatusView', () => {
  it('words and colours each session status, reading anything unknown as Disconnected', () => {
    expect(waConnectionStatusView('CONNECTED')).toEqual({ labelKey: 'crm.tools.statusConnected', tone: 'success' });
    expect(waConnectionStatusView('CONNECTING')).toEqual({ labelKey: 'crm.tools.statusConnecting', tone: 'warning' });
    expect(waConnectionStatusView('ERROR')).toEqual({ labelKey: 'crm.tools.statusError', tone: 'error' });
    expect(waConnectionStatusView('DISCONNECTED')).toEqual({ labelKey: 'crm.tools.statusDisconnected', tone: 'default' });
    expect(waConnectionStatusView('PAIRING')).toEqual({ labelKey: 'crm.tools.statusDisconnected', tone: 'default' });
  });
});

describe('waExtractionView', () => {
  it('titles and colours each job status, reading anything unknown as Cancelled', () => {
    expect(waExtractionView('RUNNING')).toEqual({ labelKey: 'crm.tools.extractionRunning', tone: 'warning' });
    expect(waExtractionView('DONE')).toEqual({ labelKey: 'crm.tools.extractionDone', tone: 'success' });
    expect(waExtractionView('FAILED')).toEqual({ labelKey: 'crm.tools.extractionFailed', tone: 'error' });
    expect(waExtractionView('CANCELLED')).toEqual({ labelKey: 'crm.tools.extractionCancelled', tone: 'default' });
    expect(waExtractionView('QUEUED')).toEqual({ labelKey: 'crm.tools.extractionCancelled', tone: 'default' });
  });
});

describe('waExtractionPercent', () => {
  it('rounds processed over total, and is 0 until the total is known', () => {
    expect(waExtractionPercent({ total: 200, processed: 50 })).toBe(25);
    expect(waExtractionPercent({ total: 3, processed: 2 })).toBe(67);
    expect(waExtractionPercent({ total: 0, processed: 0 })).toBe(0);
  });
});

const account = (over: Partial<WaAccountState> & { phone?: string | null; name?: string | null } = {}) => ({
  id: 'default',
  status: 'DISCONNECTED',
  is_linked: false,
  connected_at: null,
  ...over,
});
const LINKED = { is_linked: true, connected_at: '2026-11-20T10:00:00.000Z' };

describe('waNoneConnected', () => {
  it('is true only for known accounts of which none is connected', () => {
    expect(waNoneConnected([account({ status: 'DISCONNECTED' }), account({ id: 'a1', status: 'CONNECTING' })])).toBe(true);
    expect(waNoneConnected([account({ status: 'ERROR' }), account({ id: 'a1', status: 'CONNECTED' })])).toBe(false);
    expect(waNoneConnected([])).toBe(false);
  });
});

describe('waAccountsToStart', () => {
  it('starts the first account when nothing is connected, so its QR is there by itself', () => {
    expect(waAccountsToStart([account(), account({ id: 'a1' })])).toEqual([{ id: 'default', restart: false }]);
    expect(waAccountsToStart([account({ status: 'ERROR' })])).toEqual([{ id: 'default', restart: true }]);
    expect(waAccountsToStart([account({ is_linked: true })])).toEqual([{ id: 'default', restart: false }]);
    expect(waAccountsToStart([])).toEqual([]);
  });

  it('connects what dropped on its own, restarting what failed', () => {
    expect(
      waAccountsToStart([
        account({ status: 'CONNECTED', ...LINKED }),
        account({ id: 'a1', ...LINKED }),
        account({ id: 'a2', status: 'ERROR', ...LINKED }),
      ]),
    ).toEqual([
      { id: 'a1', restart: false },
      { id: 'a2', restart: true },
    ]);
  });

  it('leaves alone what a person disconnected while another account works, and what is starting already', () => {
    expect(waAccountsToStart([account({ status: 'CONNECTED', ...LINKED }), account({ id: 'a1', is_linked: true })])).toEqual([]);
    expect(waAccountsToStart([account({ status: 'CONNECTED', ...LINKED }), account({ id: 'a1', status: 'ERROR' })])).toEqual([]);
    expect(waAccountsToStart([account({ status: 'CONNECTING' })])).toEqual([]);
  });
});

describe('waAccountsView', () => {
  const ids = (accounts: WaAccountState[]) => {
    const { linking, linked } = waAccountsView(accounts);
    return { linking: linking?.id ?? null, linked: linked.map((item) => item.id) };
  };

  it('lists connected accounts with no QR panel', () => {
    expect(ids([account({ status: 'CONNECTED', ...LINKED }), account({ id: 'a1', status: 'CONNECTED', ...LINKED })])).toEqual({
      linking: null,
      linked: ['default', 'a1'],
    });
  });

  it('shows the QR of an account being linked beside the connected ones, and hides a free place', () => {
    const connected = account({ status: 'CONNECTED', ...LINKED });
    expect(ids([connected, account({ id: 'a1', status: 'CONNECTING' })])).toEqual({ linking: 'a1', linked: ['default'] });
    expect(ids([connected, account({ id: 'a1', status: 'ERROR' })])).toEqual({ linking: 'a1', linked: ['default'] });
    expect(ids([connected, account({ id: 'a1' })])).toEqual({ linking: null, linked: ['default'] });
    expect(ids([connected, account({ id: 'a1', status: 'CONNECTING', ...LINKED })])).toEqual({ linking: null, linked: ['default', 'a1'] });
  });

  it('always has a panel while nothing is connected: for what is starting, else the first account', () => {
    expect(ids([account(), account({ id: 'a1', status: 'CONNECTING', ...LINKED })])).toEqual({ linking: 'a1', linked: [] });
    expect(ids([account({ is_linked: true }), account({ id: 'a1', is_linked: true })])).toEqual({ linking: 'default', linked: ['a1'] });
    expect(ids([])).toEqual({ linking: null, linked: [] });
  });
});

describe('waAccountLabel', () => {
  it('names an account as well as it can', () => {
    expect(waAccountLabel({ name: 'Meera', phone: '919811112222' }, 'WhatsApp account')).toBe('Meera (+919811112222)');
    expect(waAccountLabel({ name: null, phone: '919811112222' }, 'WhatsApp account')).toBe('+919811112222');
    expect(waAccountLabel({ name: 'Meera', phone: null }, 'WhatsApp account')).toBe('Meera');
    expect(waAccountLabel({}, 'WhatsApp account')).toBe('WhatsApp account');
  });
});

describe('waAccountOptions', () => {
  it('offers the linked accounts, then those logged out since whose people are still here', () => {
    const facets = [
      { value: '910000000000', label: '+910000000000', count: 7 },
      { value: '919811112222', label: '+919811112222', count: 40 },
    ];
    expect(waAccountOptions([{ phone: '919811112222', name: 'Meera' }, { phone: '919800000001' }, { phone: null }], facets)).toEqual([
      { value: '919811112222', label: 'Meera (+919811112222)', count: 40 },
      { value: '919800000001', label: '+919800000001', count: null },
      { value: '910000000000', label: '+910000000000', count: 7 },
    ]);
    expect(waAccountOptions([], [])).toEqual([]);
  });
});

describe('waShouldRetryError', () => {
  it('retries a failed start somebody began, up to the cap', () => {
    expect(waShouldRetryError('ERROR', true, 0)).toBe(true);
    expect(waShouldRetryError('ERROR', true, WA_MAX_ERROR_RESTARTS - 1)).toBe(true);
    expect(waShouldRetryError('ERROR', true, WA_MAX_ERROR_RESTARTS)).toBe(false);
  });

  it('never retries a session nobody started, or one that has not failed', () => {
    expect(waShouldRetryError('ERROR', false, 0)).toBe(false);
    expect(waShouldRetryError('CONNECTING', true, 0)).toBe(false);
  });
});

describe('the groups engine', () => {
  it('is Baileys, offered only when this stack runs it', () => {
    expect(WA_GROUPS_ENGINE).toBe('baileys');
    expect(waGroupsEngineReady([{ id: 'whatsapp-web.js', available: true }, { id: 'baileys', available: true }])).toBe(true);
    expect(waGroupsEngineReady([{ id: 'whatsapp-web.js', available: true }, { id: 'baileys', available: false }])).toBe(false);
    expect(waGroupsEngineReady([{ id: 'whatsapp-web.js', available: true }])).toBe(false);
    expect(waGroupsEngineReady(undefined)).toBe(false);
    expect(waGroupsEngineReady(null)).toBe(false);
  });

  it('marks an account linked on it, and none other (an older one has no engine)', () => {
    expect(waOnGroupsEngine({ engine: 'baileys' })).toBe(true);
    expect(waOnGroupsEngine({ engine: 'whatsapp-web.js' })).toBe(false);
    expect(waOnGroupsEngine({})).toBe(false);
  });
});
