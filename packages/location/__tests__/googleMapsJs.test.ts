import { afterEach, describe, expect, it } from 'vitest';
import { loadGoogleMaps, resetGoogleMapsLoader, type MapsApi } from '../src/googleMapsJs';

/** Loading the Maps script once per page, shared by mWeb's Nearby map and Admin's Real-Time Users map. */

type MapsGlobal = { google?: unknown; __duncitGoogleMaps?: () => void };
const win = globalThis as unknown as MapsGlobal;
const lastScript = () => document.head.querySelector<HTMLScriptElement>('script[src*="maps.googleapis.com"]');
const api = { Map: class {} } as unknown as MapsApi;

afterEach(() => {
  resetGoogleMapsLoader();
  delete win.google;
  delete win.__duncitGoogleMaps;
  document.head.querySelectorAll('script').forEach((s) => s.remove());
});

describe('loadGoogleMaps', () => {
  it('answers the API already on the page without adding a script', async () => {
    win.google = { maps: api };
    await expect(loadGoogleMaps('key')).resolves.toBe(api);
    expect(lastScript()).toBeNull();
  });

  it('refuses without a key, and adds no script', async () => {
    await expect(loadGoogleMaps('')).rejects.toThrow('MAPS_KEY_MISSING');
    expect(lastScript()).toBeNull();
  });

  it('adds one script for concurrent loads, with the key encoded, and resolves on its callback', async () => {
    const first = loadGoogleMaps('a b');
    const second = loadGoogleMaps('a b');
    expect(document.head.querySelectorAll('script')).toHaveLength(1);
    expect(lastScript()?.src).toContain('key=a%20b');
    expect(lastScript()?.src).toContain('callback=__duncitGoogleMaps');
    win.google = { maps: api };
    win.__duncitGoogleMaps?.();
    await expect(first).resolves.toBe(api);
    await expect(second).resolves.toBe(api);
  });

  it('fails when the callback fires with no API, and loads afresh on the next try', async () => {
    const failed = loadGoogleMaps('key');
    win.__duncitGoogleMaps?.();
    await expect(failed).rejects.toThrow('MAPS_SCRIPT_FAILED');
    expect(lastScript()).toBeNull();
    void loadGoogleMaps('key').catch(() => undefined);
    expect(lastScript()).not.toBeNull();
  });

  it('fails when the script cannot load', async () => {
    const failed = loadGoogleMaps('key');
    lastScript()?.dispatchEvent(new Event('error'));
    await expect(failed).rejects.toThrow('MAPS_SCRIPT_FAILED');
  });
});
