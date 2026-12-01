/**
 * A user agent as a person recognises it, not as a browser writes it.
 *
 * Deliberately crude: the whole string is unreadable in an email, and the
 * question a reader is answering is "was that my phone or not", which the
 * browser and the platform answer between them.
 */
export function deviceLabel(userAgent?: string | null): string {
  const ua = (userAgent ?? '').trim();
  if (!ua) return 'An unrecognised device';
  const browser = firstLabel(ua, BROWSERS, 'A browser');
  const platform = firstLabel(ua, PLATFORMS, '');
  return platform ? `${browser} on ${platform}` : browser;
}

type UserAgentRule = readonly [RegExp, string];

/**
 * ORDER IS THE LOGIC, which is why these are lists and not a map.
 *
 * Every Chromium browser's user agent also says "Safari", and Edge's says
 * "Chrome" as well — so the only thing separating them is which pattern is
 * asked first. The Duncit app is last because a webview inside it still names
 * its engine, and naming the engine is more useful than naming the shell.
 */
const BROWSERS: readonly UserAgentRule[] = [
  [/edg\//i, 'Edge'],
  [/chrome|crios/i, 'Chrome'],
  [/firefox|fxios/i, 'Firefox'],
  [/safari/i, 'Safari'],
  [/okhttp|expo|duncit/i, 'the Duncit app'],
];

const PLATFORMS: readonly UserAgentRule[] = [
  [/android/i, 'Android'],
  [/iphone|ipad|ios/i, 'iOS'],
  [/windows/i, 'Windows'],
  [/mac os|macintosh/i, 'macOS'],
  [/linux/i, 'Linux'],
];

const firstLabel = (ua: string, rules: readonly UserAgentRule[], fallback: string): string =>
  rules.find(([pattern]) => pattern.test(ua))?.[1] ?? fallback;
