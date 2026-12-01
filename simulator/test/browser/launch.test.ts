import { beforeEach, describe, expect, it, vi } from 'vitest';
import { contextOptions, launchBrowser, launchOptions } from '../../src/browser/launch.ts';
import { specOf } from '../helpers/spec.ts';

const engines = vi.hoisted(() => ({ chromium: { launch: vi.fn() }, firefox: { launch: vi.fn() }, webkit: { launch: vi.fn() } }));
vi.mock('playwright-core', () => engines);

const PROXY = 'http://127.0.0.1:4000';
const config = { chromiumChannel: '', chromiumSandbox: true };
const ENGINES = ['chromium', 'firefox', 'webkit'] as const;

beforeEach(() => {
  vi.clearAllMocks();
});

describe('launchOptions', () => {
  it('sends all of Chromium’s traffic, loopback included, to the proxy at the device’s pixel ratio', () => {
    const options = launchOptions(specOf({ device: { scale: 3 } }), PROXY, config);
    expect(options).toMatchObject({ headless: true, chromiumSandbox: true, proxy: { server: PROXY, bypass: '<-loopback>' } });
    expect(options.args).toContain('--force-device-scale-factor=3');
    expect(options.args).toContain('--force-webrtc-ip-handling-policy=disable_non_proxied_udp');
    expect(options.args).toContain('--disable-quic');
    expect(options).not.toHaveProperty('channel');
  });

  it('uses an installed browser and no sandbox only when the worker is told to', () => {
    const options = launchOptions(specOf(), PROXY, { chromiumChannel: 'msedge', chromiumSandbox: false });
    expect(options).toMatchObject({ channel: 'msedge', chromiumSandbox: false });
  });

  it('closes Firefox’s own ways around the proxy by preference', () => {
    expect(launchOptions(specOf({ browser: 'firefox' }), PROXY, config)).toEqual({
      headless: true,
      proxy: { server: PROXY },
      firefoxUserPrefs: {
        'network.proxy.allow_hijacking_localhost': true,
        'media.peerconnection.enabled': false,
        'network.http.http3.enable': false,
      },
    });
  });

  it('gives WebKit the proxy and nothing Chromium-only', () => {
    const options = launchOptions(specOf({ browser: 'webkit' }), PROXY, { chromiumChannel: 'msedge', chromiumSandbox: true });
    expect(options).toEqual({ headless: true, proxy: { server: PROXY } });
  });
});

describe('contextOptions', () => {
  it('is the device, with downloads, permissions and service workers off', () => {
    const spec = specOf({ device: { user_agent: 'Phone/1.0', locale: 'hi-IN', timezone: 'Asia/Dubai' } });
    expect(contextOptions(spec)).toEqual({
      viewport: { width: 390, height: 844 },
      screen: { width: 390, height: 844 },
      deviceScaleFactor: 2,
      hasTouch: true,
      isMobile: true,
      locale: 'hi-IN',
      timezoneId: 'Asia/Dubai',
      userAgent: 'Phone/1.0',
      acceptDownloads: false,
      serviceWorkers: 'block',
      permissions: [],
      ignoreHTTPSErrors: false,
    });
  });

  it('keeps the browser’s own user agent when the device names none', () => {
    expect(contextOptions(specOf())).not.toHaveProperty('userAgent');
  });

  it('never asks Firefox for mobile emulation, which it refuses', () => {
    expect(contextOptions(specOf({ browser: 'firefox' }))).not.toHaveProperty('isMobile');
    expect(contextOptions(specOf({ browser: 'webkit', device: { mobile: false } }))).toMatchObject({ isMobile: false });
  });
});

describe('launchBrowser', () => {
  it.each(ENGINES)('starts %s and no other engine', async (browser) => {
    const started = { engine: browser };
    engines[browser].launch.mockResolvedValue(started);
    const spec = specOf({ browser });
    await expect(launchBrowser(spec, PROXY, config)).resolves.toBe(started);
    expect(engines[browser].launch).toHaveBeenCalledExactlyOnceWith(launchOptions(spec, PROXY, config));
    for (const other of ENGINES) expect(engines[other].launch).toHaveBeenCalledTimes(other === browser ? 1 : 0);
  });
});
