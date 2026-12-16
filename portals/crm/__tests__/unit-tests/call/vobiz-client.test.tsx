import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { logs } from '@duncit/logs';
import { createVobizClient } from '@/lib/vobizClient';
import { useAudioDevices } from '@/hooks/useAudioDevices';

const sdk = vi.hoisted(() => ({ options: [] as Array<Record<string, unknown>>, client: { webRTC: () => true } }));

vi.mock('vobiz-webrtc-sdk', () => ({
  default: class {
    client = sdk.client;
    constructor(options: Record<string, unknown>) {
      sdk.options.push(options);
    }
  },
}));

describe('createVobizClient', () => {
  it('loads the SDK and starts it logging errors only, with no third-party noise-reduction worklet', async () => {
    await expect(createVobizClient()).resolves.toBe(sdk.client);
    expect(sdk.options).toEqual([{ debug: 'ERROR', enableNoiseReduction: false, closeProtection: false }]);
  });
});

const device = (kind: MediaDeviceKind, deviceId: string): MediaDeviceInfo =>
  ({ kind, deviceId, label: deviceId, groupId: 'g', toJSON: () => ({}) }) as MediaDeviceInfo;

/** A browser's mediaDevices with the given devices; `change` fires its devicechange listener. */
function stubMedia(list: MediaDeviceInfo[]) {
  const listeners = new Set<() => void>();
  const media = {
    enumerateDevices: vi.fn(async () => list),
    addEventListener: vi.fn((_type: string, fn: () => void) => listeners.add(fn)),
    removeEventListener: vi.fn((_type: string, fn: () => void) => listeners.delete(fn)),
  };
  vi.stubGlobal('navigator', { ...globalThis.navigator, mediaDevices: media });
  return { media, change: () => listeners.forEach((fn) => fn()) };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('useAudioDevices', () => {
  it('lists the microphones and speakers apart, and lists again when headphones are plugged in', async () => {
    const list = [device('audioinput', 'mic-1'), device('audiooutput', 'spk-1'), device('videoinput', 'cam-1')];
    const { media, change } = stubMedia(list);
    const { result, unmount } = renderHook(() => useAudioDevices(true));
    await waitFor(() => expect(result.current.mics.map((d) => d.deviceId)).toEqual(['mic-1']));
    expect(result.current.speakers.map((d) => d.deviceId)).toEqual(['spk-1']);

    list.push(device('audioinput', 'headset'));
    await act(async () => change());
    expect(result.current.mics.map((d) => d.deviceId)).toEqual(['mic-1', 'headset']);

    unmount();
    expect(media.removeEventListener).toHaveBeenCalledWith('devicechange', expect.any(Function));
  });

  it('asks nothing while inactive, or of a browser that cannot list devices', () => {
    const { media } = stubMedia([]);
    expect(renderHook(() => useAudioDevices(false)).result.current).toEqual({ mics: [], speakers: [] });
    expect(media.enumerateDevices).not.toHaveBeenCalled();

    vi.stubGlobal('navigator', { ...globalThis.navigator, mediaDevices: undefined });
    expect(renderHook(() => useAudioDevices(true)).result.current).toEqual({ mics: [], speakers: [] });
  });

  it('logs a listing the browser refused, and drops one that answers after unmount', async () => {
    const warn = vi.spyOn(logs.portal.crm, 'warn').mockImplementation(() => undefined);
    const { media } = stubMedia([]);
    const refusal = new Error('NotAllowedError');
    media.enumerateDevices.mockRejectedValueOnce(refusal);
    renderHook(() => useAudioDevices(true));
    await waitFor(() => expect(warn).toHaveBeenCalledWith('useAudioDevices', 'enumerateDevices', { error: refusal }));

    let answer: (value: MediaDeviceInfo[]) => void = () => undefined;
    media.enumerateDevices.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    const late = renderHook(() => useAudioDevices(true));
    late.unmount();
    await act(async () => answer([device('audioinput', 'mic-9')]));
    expect(late.result.current.mics).toEqual([]);
  });
});
