import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const source = vi.hoisted(() => ({ key: 'maps-key', load: vi.fn() }));
vi.mock('../src/queries', () => ({ useGoogleMapsApiKey: () => source.key }));
vi.mock('../src/googleMapsJs', () => ({ loadGoogleMaps: source.load }));

const { useMapsApi } = await import('../src/useMapsApi');
const api = { Map: vi.fn() };
const onFailed = vi.fn();

beforeEach(() => {
  source.key = 'maps-key';
  source.load.mockReset();
  onFailed.mockReset();
});

describe('useMapsApi', () => {
  it('loads the API once for the runtime key', async () => {
    source.load.mockResolvedValue(api);
    const { result, rerender } = renderHook(() => useMapsApi(onFailed));
    expect(result.current.kind).toBe('loading');
    await waitFor(() => expect(result.current).toEqual({ kind: 'ready', maps: api }));
    rerender();
    expect(source.load.mock.calls).toEqual([['maps-key']]);
    expect(onFailed).not.toHaveBeenCalled();
  });

  it('asks for nothing without a key, and loads when the key arrives', async () => {
    source.key = '';
    source.load.mockResolvedValue(api);
    const { result, rerender } = renderHook(() => useMapsApi(onFailed));
    expect(result.current.kind).toBe('no-key');
    expect(source.load).not.toHaveBeenCalled();
    source.key = 'late-key';
    rerender();
    await waitFor(() => expect(result.current.kind).toBe('ready'));
    expect(source.load).toHaveBeenCalledWith('late-key');
  });

  it('tells the caller why the script failed', async () => {
    const error = new Error('MAPS_SCRIPT_FAILED');
    source.load.mockRejectedValue(error);
    const { result } = renderHook(() => useMapsApi(onFailed));
    await waitFor(() => expect(result.current.kind).toBe('failed'));
    expect(onFailed).toHaveBeenCalledWith(error);
  });

  it.each(['resolves', 'rejects'])('changes nothing when the script %s after the page has gone', async (how) => {
    let settle = () => {};
    source.load.mockReturnValue(new Promise((resolve, reject) => {
      settle = () => (how === 'resolves' ? resolve(api) : reject(new Error('late')));
    }));
    const { result, unmount } = renderHook(() => useMapsApi(onFailed));
    unmount();
    await act(async () => settle());
    expect(result.current.kind).toBe('loading');
  });
});
