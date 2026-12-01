import { chromium, firefox, webkit, type Browser, type BrowserContextOptions, type LaunchOptions } from 'playwright-core';
import type { WorkerConfig } from '../config.ts';
import type { SessionSpec } from './spec.ts';

/**
 * One browser PROCESS per session, not one context in a shared one: a session
 * that crashes or is compromised takes nothing with it.
 *
 * Chromium is started at the device's own pixel ratio. With the ratio only
 * emulated, the screencast is captured at CSS pixels (393 wide for an iPhone);
 * forced at launch, it is the picture the device would really show.
 */

const CHROMIUM_ARGS: readonly string[] = [
  // Media and DNS must not leave by a road the egress proxy does not see.
  '--force-webrtc-ip-handling-policy=disable_non_proxied_udp',
  '--disable-quic',
  '--disable-background-networking',
  '--disable-component-update',
  '--disable-sync',
  '--no-first-run',
];

const FIREFOX_PREFS = {
  'network.proxy.allow_hijacking_localhost': true,
  'media.peerconnection.enabled': false,
  'network.http.http3.enable': false,
};

type LaunchConfig = Pick<WorkerConfig, 'chromiumChannel' | 'chromiumSandbox'>;

export function launchOptions(spec: SessionSpec, proxyUrl: string, config: LaunchConfig): LaunchOptions {
  const common: LaunchOptions = { headless: true, proxy: { server: proxyUrl, bypass: '<-loopback>' } };
  if (spec.browser === 'chromium') {
    return {
      ...common,
      chromiumSandbox: config.chromiumSandbox,
      args: [...CHROMIUM_ARGS, `--force-device-scale-factor=${spec.device.scale}`],
      ...(config.chromiumChannel ? { channel: config.chromiumChannel } : {}),
    };
  }
  // Neither engine understands Chromium's bypass token; loopback is sent to the proxy by preference instead.
  const proxy = { server: proxyUrl };
  return spec.browser === 'firefox' ? { ...common, proxy, firefoxUserPrefs: FIREFOX_PREFS } : { ...common, proxy };
}

export function contextOptions(spec: SessionSpec): BrowserContextOptions {
  const { device } = spec;
  const options: BrowserContextOptions = {
    viewport: { width: device.width, height: device.height },
    screen: { width: device.width, height: device.height },
    deviceScaleFactor: device.scale,
    hasTouch: device.touch,
    locale: device.locale,
    timezoneId: device.timezone,
    acceptDownloads: false,
    // A service worker answers requests Playwright's interception never sees.
    serviceWorkers: 'block',
    permissions: [],
    ignoreHTTPSErrors: false,
  };
  if (device.user_agent) options.userAgent = device.user_agent;
  // Firefox has no mobile emulation and refuses the option outright.
  if (spec.browser !== 'firefox') options.isMobile = device.mobile;
  return options;
}

const ENGINES = { chromium, firefox, webkit };

export function launchBrowser(spec: SessionSpec, proxyUrl: string, config: LaunchConfig): Promise<Browser> {
  return ENGINES[spec.browser].launch(launchOptions(spec, proxyUrl, config));
}
