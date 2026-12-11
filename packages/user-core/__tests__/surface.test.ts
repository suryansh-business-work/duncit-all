import { describe, expect, it } from 'vitest';

import {
  APP_HEADER,
  APP_ID_HEADER,
  APP_VERSION_HEADER,
  PLATFORM_HEADER,
  SURFACE_HEADER,
  clientIdentityHeaders,
  nativeBuildHeaders,
  nativeBuildIdentity,
  nativePlatformHeaders,
} from '../src/surface';

describe('nativePlatformHeaders', () => {
  it('names the store build the server reads as Android or iOS', () => {
    expect(nativePlatformHeaders('android')).toEqual({ 'x-duncit-platform': 'ANDROID' });
    expect(nativePlatformHeaders('ios')).toEqual({ [PLATFORM_HEADER]: 'IOS' });
  });

  it('sends nothing from the web build, so a browser preflight never meets the header', () => {
    expect(nativePlatformHeaders('web')).toEqual({});
    expect(nativePlatformHeaders('windows')).toEqual({});
    expect(nativePlatformHeaders('')).toEqual({});
  });
});

describe('nativeBuildHeaders', () => {
  it('names the installed build by its store identifier and version', () => {
    expect(nativeBuildHeaders('android', { appId: 'com.duncit.mobile', version: '1.87.1591' })).toEqual({
      [APP_ID_HEADER]: 'com.duncit.mobile',
      [APP_VERSION_HEADER]: '1.87.1591',
    });
    expect(nativeBuildHeaders('ios', { appId: ' com.duncit.venuestudio ', version: ' 1.0.3 ' })).toEqual({
      'x-duncit-app-id': 'com.duncit.venuestudio',
      'x-duncit-app-version': '1.0.3',
    });
  });

  it('leaves out a part the build does not know instead of sending it empty', () => {
    expect(nativeBuildHeaders('android', { appId: null, version: '1.0.1' })).toEqual({ [APP_VERSION_HEADER]: '1.0.1' });
    expect(nativeBuildHeaders('ios', { appId: 'com.duncit.crm', version: '   ' })).toEqual({ [APP_ID_HEADER]: 'com.duncit.crm' });
    expect(nativeBuildHeaders('ios', {})).toEqual({});
  });

  it('sends nothing from the web build, so a browser preflight never meets the headers', () => {
    expect(nativeBuildHeaders('web', { appId: 'com.duncit.mobile', version: '1.87.1591' })).toEqual({});
  });
});

describe('nativeBuildIdentity', () => {
  const config = { version: '1.87.1591', ios: { bundleIdentifier: 'com.duncit.ios' }, android: { package: 'com.duncit.android' } };

  it('reads the identifier of the store the build runs on, and its version', () => {
    expect(nativeBuildIdentity('ios', config)).toEqual({ appId: 'com.duncit.ios', version: '1.87.1591' });
    expect(nativeBuildIdentity('android', config)).toEqual({ appId: 'com.duncit.android', version: '1.87.1591' });
  });

  it('knows nothing when the build has no config, or no section for its store', () => {
    expect(nativeBuildIdentity('ios', null)).toEqual({ appId: undefined, version: undefined });
    expect(nativeBuildIdentity('android', { version: '1.0.1', android: null })).toEqual({ appId: undefined, version: '1.0.1' });
  });
});

describe('clientIdentityHeaders', () => {
  it('names the surface and the app in the two headers nginx allowlists', () => {
    expect(clientIdentityHeaders('MWEB', 'mweb')).toEqual({
      [SURFACE_HEADER]: 'MWEB',
      [APP_HEADER]: 'mweb',
    });
  });

  it('sends only the surface when the caller cannot name an app — never a fabricated key', () => {
    expect(clientIdentityHeaders('WEBSITE', '')).toEqual({ [SURFACE_HEADER]: 'WEBSITE' });
    expect(clientIdentityHeaders('WEBSITE', '')).not.toHaveProperty(APP_HEADER);
  });

  it('treats a whitespace-only app key as no key at all', () => {
    expect(clientIdentityHeaders('NATIVE', '   ')).toEqual({ [SURFACE_HEADER]: 'NATIVE' });
  });

  it('trims the app key so a padded portal name still matches its rate-limiter row', () => {
    expect(clientIdentityHeaders('PORTAL', '  finance  ')).toEqual({
      [SURFACE_HEADER]: 'PORTAL',
      [APP_HEADER]: 'finance',
    });
  });

  it('carries the exact header names every transport already sends', () => {
    const headers = clientIdentityHeaders('ADMIN_PORTAL', 'admin');

    expect(headers['x-duncit-surface']).toBe('ADMIN_PORTAL');
    expect(headers['x-duncit-app']).toBe('admin');
  });
});
