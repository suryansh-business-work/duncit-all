/**
 * A person's own sign-ins, in words: Profile › Login activity in every console
 * (a table) and in the Duncit CRM app (a list). What comes back is whatever the
 * user agent and an offline geo-IP guess gave away, so any part can be missing.
 *
 * Every key is a literal `t('…')`: the translation gate only sees literals.
 */

export type LoginActivityTranslate = (
  key: string,
  options?: { vars?: Record<string, string | number> },
) => string;

/** The parts of one sign-in the words are made of. */
export interface LoginActivityLike {
  provider?: string | null;
  city?: string | null;
  region?: string | null;
  country?: string | null;
  browser?: string | null;
  os?: string | null;
  device_type?: string | null;
  surface?: string | null;
  origin_host?: string | null;
}

/** How a sign-in can be made, each in words. */
export const loginMethodOptions = (t: LoginActivityTranslate): { value: string; label: string }[] => [
  { value: 'EMAIL', label: t('shell.profile.activity.methodPassword') },
  { value: 'OTP', label: t('shell.profile.activity.methodCode') },
  { value: 'GOOGLE', label: t('shell.profile.activity.methodGoogle') },
  { value: 'APPLE', label: t('shell.profile.activity.methodApple') },
];

/** "Password", "One-time code", … or "Unknown". */
export function loginMethodLabel(t: LoginActivityTranslate, provider: string | null | undefined): string {
  return (
    loginMethodOptions(t).find((option) => option.value === provider)?.label ??
    t('shell.profile.activity.unknown')
  );
}

/** How the last sign-in was made, as the end of a sentence ("with password"); '' when unknown. */
export function lastSignInVia(t: LoginActivityTranslate, provider: string | null | undefined): string {
  switch (provider) {
    case 'EMAIL':
      return t('shell.profile.security.viaPassword');
    case 'OTP':
      return t('shell.profile.security.viaCode');
    case 'GOOGLE':
      return t('shell.profile.security.viaGoogle');
    case 'APPLE':
      return t('shell.profile.security.viaApple');
    default:
      return '';
  }
}

function deviceKind(t: LoginActivityTranslate, deviceType: string | null | undefined): string {
  switch (deviceType) {
    case 'MOBILE':
      return t('shell.profile.activity.deviceMobile');
    case 'TABLET':
      return t('shell.profile.activity.deviceTablet');
    case 'DESKTOP':
      return t('shell.profile.activity.deviceDesktop');
    default:
      return '';
  }
}

/** "Chrome on Windows · Computer": whatever parts the user agent gave away. */
export function loginDeviceLabel(t: LoginActivityTranslate, row: LoginActivityLike): string {
  const agent =
    row.browser && row.os
      ? t('shell.profile.activity.deviceOn', { vars: { browser: row.browser, os: row.os } })
      : row.browser || row.os || '';
  const parts = [agent, deviceKind(t, row.device_type)].filter(Boolean);
  return parts.length ? parts.join(' · ') : t('shell.profile.activity.unknown');
}

/** "Lucknow, UP, IN": an offline geo-IP guess, so any part can be missing. */
export function loginPlaceLabel(t: LoginActivityTranslate, row: LoginActivityLike): string {
  const parts = [row.city, row.region, row.country].filter(Boolean);
  return parts.length ? parts.join(', ') : t('shell.profile.activity.unknown');
}

/** The console's own host when the browser sent one; the app and mWeb by their surface. */
export function loginSurfaceLabel(t: LoginActivityTranslate, row: LoginActivityLike): string {
  if (row.origin_host) return row.origin_host;
  if (row.surface === 'NATIVE') return t('shell.profile.activity.surfaceApp');
  if (row.surface === 'MWEB') return t('shell.profile.activity.surfaceWeb');
  return t('shell.profile.activity.unknown');
}
