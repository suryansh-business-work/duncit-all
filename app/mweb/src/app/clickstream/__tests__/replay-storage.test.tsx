import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CONSENT_COOKIE, makeConsent, writeWebConsent } from '@duncit/utils';
import type { ProductEventPayload, ReplayChunk } from '@duncit/user-core';
import { configWith } from './config.fixture';

const recordStop = vi.fn();
let emit: ((event: unknown) => void) | null = null;
const record = vi.fn((options: { emit: (event: unknown) => void; maskAllInputs: boolean }) => {
  emit = options.emit;
  return recordStop;
});
vi.mock('rrweb', () => ({ record }));

const upload = vi.fn(async (_chunk: ReplayChunk) => ({ stored: true, reason: null }));
vi.mock('../replayUpload', () => ({ uploadReplayChunk: upload }));

beforeEach(() => {
  record.mockClear();
  recordStop.mockClear();
  upload.mockClear();
  emit = null;
  localStorage.clear();
  writeWebConsent(makeConsent({ analytics: true, marketing: false }));
});

afterEach(() => {
  cleanup();
  document.cookie = `${CONSENT_COOKIE}=; path=/; max-age=0`;
  vi.restoreAllMocks();
});

describe('useSessionReplay', () => {
  it('records with inputs masked only while replay is on, and stops on an excluded screen', async () => {
    vi.resetModules();
    const { clickstreamGate } = await import('../gate');
    const { productTracker } = await import('../../productAnalytics');
    const { useSessionReplay } = await import('../useSessionReplay');
    clickstreamGate.set(configWith(['session_replay']));
    productTracker().open();
    const view = renderHook(({ screen }) => useSessionReplay(screen), { initialProps: { screen: '/home' } });
    await vi.waitFor(() => expect(record).toHaveBeenCalledTimes(1));
    expect(record.mock.calls[0][0]).toMatchObject({ maskAllInputs: true, blockClass: 'cs-block' });
    act(() => {
      for (let index = 0; index < 200; index += 1) emit?.({ type: 3, data: { n: index } });
    });
    await vi.waitFor(() => expect(upload).toHaveBeenCalledTimes(1));
    expect(upload.mock.calls[0][0]).toMatchObject({ kind: 'DOM', event_count: 200, screen: '/home' });
    view.rerender({ screen: '/login/with-otp' });
    expect(recordStop).toHaveBeenCalled();
    act(() => globalThis.window.dispatchEvent(new Event('pagehide')));
  });

  it('loads nothing while replay is off', async () => {
    vi.resetModules();
    const { clickstreamGate } = await import('../gate');
    const { productTracker } = await import('../../productAnalytics');
    const { useSessionReplay } = await import('../useSessionReplay');
    clickstreamGate.set(configWith([]));
    productTracker().open();
    renderHook(() => useSessionReplay('/home'));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(record).not.toHaveBeenCalled();
  });
});

describe('uploadReplayChunk', () => {
  const chunk: ReplayChunk = { session_id: 's1', seq: 0, kind: 'DOM', screen: '/home', started_at: '2026-12-02T10:00:00.000Z', ended_at: '2026-12-02T10:00:05.000Z', event_count: 1, events: [{ a: 1 }] };

  it('posts the chunk with the client headers and answers what the server said', async () => {
    const { uploadReplayChunk } = await vi.importActual<typeof import('../replayUpload')>('../replayUpload');
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ stored: true, reason: null }), { status: 200 }));
    await expect(uploadReplayChunk(chunk)).resolves.toEqual({ stored: true, reason: null });
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toMatch(/\/clickstream\/replay$/);
    const body = JSON.parse(String(init?.body));
    expect(body).toMatchObject({ session_id: 's1', seq: 0, kind: 'DOM', platform: 'mweb' });
    expect(body.data ?? body.data_gzip_b64).toBeTruthy();
    expect((init?.headers as Record<string, string>)['x-consent']).toBeDefined();
  });

  it('reads a refusal of the body as INVALID and any other failure as a network problem', async () => {
    const { uploadReplayChunk } = await vi.importActual<typeof import('../replayUpload')>('../replayUpload');
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response('', { status: 400 })).mockResolvedValueOnce(new Response('', { status: 502 }));
    await expect(uploadReplayChunk(chunk)).resolves.toEqual({ stored: false, reason: 'INVALID' });
    await expect(uploadReplayChunk(chunk)).resolves.toEqual({ stored: false, reason: 'NETWORK' });
  });
});

describe('localQueueStorage', () => {
  it('keeps the queue only with analytics consent, and hands it back once', async () => {
    const { localQueueStorage } = await import('../../productAnalytics');
    const event = { event_name: 'app_open' } as ProductEventPayload;
    await localQueueStorage.save([event]);
    expect(await localQueueStorage.load()).toEqual([event]);
    expect(await localQueueStorage.load()).toEqual([]);
    document.cookie = `${CONSENT_COOKIE}=; path=/; max-age=0`;
    await localQueueStorage.save([event]);
    expect(localStorage.getItem('duncit.clickstream.queue')).toBeNull();
    localStorage.setItem('duncit.clickstream.queue', '{"not":"a list"}');
    expect(await localQueueStorage.load()).toEqual([]);
  });
});

describe('the gate', () => {
  it('loads the config for mWeb from the server, and describes the device', async () => {
    vi.resetModules();
    const { apolloClient } = await import('../../../apollo');
    const query = vi.spyOn(apolloClient, 'query').mockResolvedValue({ data: { clickstreamClientConfig: configWith(['scroll']) } } as never);
    const gate = await import('../gate');
    await gate.refreshClickstreamConfig();
    expect(query).toHaveBeenCalledWith(expect.objectContaining({ variables: expect.objectContaining({ platform: 'mweb' }), fetchPolicy: 'network-only' }));
    expect(gate.clickstreamGate.feature('scroll')).toBe(true);
    gate.stopClickstreamConfig();
    expect(gate.deviceFields()).toMatchObject({ viewport_w: expect.any(Number), orientation: expect.stringMatching(/portrait|landscape/) });
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    expect(gate.deviceFields().network_type).toBe('offline');
  });

  it('keeps going when the config cannot be loaded', async () => {
    vi.resetModules();
    const { apolloClient } = await import('../../../apollo');
    vi.spyOn(apolloClient, 'query').mockResolvedValue({ data: undefined } as never);
    const gate = await import('../gate');
    await expect(gate.refreshClickstreamConfig()).resolves.toBeUndefined();
    expect(gate.clickstreamGate.current()).toBeNull();
    gate.stopClickstreamConfig();
  });
});
