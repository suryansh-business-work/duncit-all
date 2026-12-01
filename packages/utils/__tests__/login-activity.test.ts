import { describe, expect, it } from 'vitest';
import {
  lastSignInVia,
  loginDeviceLabel,
  loginMethodLabel,
  loginPlaceLabel,
  loginSurfaceLabel,
} from '../src';

/** The key, with its values, so a test reads which words were picked. */
const t = (key: string, options?: { vars?: Record<string, string | number> }) => {
  const name = key.slice(key.lastIndexOf('.') + 1);
  const vars = Object.values(options?.vars ?? {});
  return vars.length ? `${name}(${vars.join('|')})` : name;
};

describe('login activity in words', () => {
  it('says how a sign-in was made', () => {
    expect(['EMAIL', 'OTP', 'GOOGLE', 'APPLE'].map((p) => loginMethodLabel(t, p))).toEqual([
      'methodPassword',
      'methodCode',
      'methodGoogle',
      'methodApple',
    ]);
    expect(loginMethodLabel(t, 'PASSKEY')).toBe('unknown');
    expect(loginMethodLabel(t, null)).toBe('unknown');
  });

  it('ends the last sign-in sentence with the method, or with nothing', () => {
    expect(['EMAIL', 'OTP', 'GOOGLE', 'APPLE'].map((p) => lastSignInVia(t, p))).toEqual([
      'viaPassword',
      'viaCode',
      'viaGoogle',
      'viaApple',
    ]);
    expect(lastSignInVia(t, null)).toBe('');
  });

  it('describes the device from whatever the user agent gave away', () => {
    expect(loginDeviceLabel(t, { browser: 'Chrome', os: 'Windows', device_type: 'DESKTOP' })).toBe(
      'deviceOn(Chrome|Windows) · deviceDesktop',
    );
    expect(loginDeviceLabel(t, { browser: null, os: 'Android', device_type: 'MOBILE' })).toBe(
      'Android · deviceMobile',
    );
    expect(loginDeviceLabel(t, { browser: 'Safari', os: null, device_type: 'TABLET' })).toBe(
      'Safari · deviceTablet',
    );
    expect(loginDeviceLabel(t, { device_type: 'BOT' })).toBe('unknown');
  });

  it('keeps only the place parts the geo-IP guess found', () => {
    expect(loginPlaceLabel(t, { city: 'Lucknow', region: 'UP', country: 'IN' })).toBe('Lucknow, UP, IN');
    expect(loginPlaceLabel(t, { city: null, region: null, country: 'IN' })).toBe('IN');
    expect(loginPlaceLabel(t, {})).toBe('unknown');
  });

  it('names the host, else the app or the website', () => {
    expect(loginSurfaceLabel(t, { origin_host: 'crm.duncit.com', surface: 'PORTAL' })).toBe('crm.duncit.com');
    expect(loginSurfaceLabel(t, { surface: 'NATIVE' })).toBe('surfaceApp');
    expect(loginSurfaceLabel(t, { surface: 'MWEB' })).toBe('surfaceWeb');
    expect(loginSurfaceLabel(t, { surface: null })).toBe('unknown');
  });
});
