import type { Translate } from './i18n/useTranslation';
import type { MediaDimensions } from './FileDetails';
import type { FileCaps } from './utils';

/**
 * Limits one picker adds to Upload Settings for the videos it takes — a feature
 * with its own rules (Learnings) narrows them, it never widens them.
 */
export interface VideoRules {
  maxMb?: number;
  /** File extensions, lower-case: `['mp4', 'webm']`. */
  formats?: readonly string[];
  minSeconds?: number;
  maxSeconds?: number;
  /** Taller than it is wide. */
  vertical?: boolean;
}

const smaller = (a: number | undefined, b: number | undefined) => {
  if (a === undefined) return b;
  return b === undefined ? a : Math.min(a, b);
};

/** The formats both lists allow; the one that exists when only one does. */
function common(a: readonly string[] | undefined, b: readonly string[] | undefined): string[] | undefined {
  if (!a?.length) return b ? [...b] : undefined;
  if (!b?.length) return [...a];
  return a.filter((format) => b.includes(format));
}

/** Upload Settings' caps with the picker's own rules on top. */
export function withVideoRules(caps: Readonly<FileCaps>, rules: VideoRules | undefined): FileCaps {
  if (!rules) return caps;
  return {
    ...caps,
    maxVideoMb: smaller(caps.maxVideoMb, rules.maxMb),
    allowedVideoFormats: common(caps.allowedVideoFormats, rules.formats),
  };
}

/** What the picked video breaks, in words, or null. Read once its metadata is in. */
export function videoRuleProblem(
  dims: MediaDimensions | null,
  rules: VideoRules | undefined,
  t: Translate,
): string | null {
  if (!dims || !rules) return null;
  const seconds = Math.round(dims.duration ?? 0);
  if (rules.minSeconds && seconds > 0 && seconds < rules.minSeconds) {
    return t('media.device.ruleTooShort', { vars: { seconds, min: rules.minSeconds } });
  }
  if (rules.maxSeconds && seconds > rules.maxSeconds) {
    return t('media.device.ruleTooLong', { vars: { seconds, max: rules.maxSeconds } });
  }
  if (rules.vertical && dims.width > 0 && dims.width >= dims.height) return t('media.device.ruleNotVertical');
  return null;
}
