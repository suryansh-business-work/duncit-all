import type { Translator } from '@duncit/app-settings';

type T = Translator['t'];

/** How a list's membership moves after it is saved, in the order the form offers it. */
export const AUDIENCE_MODES = ['LIVE', 'FIXED', 'GROWING'] as const;
export type AudienceMode = (typeof AUDIENCE_MODES)[number];

export const modeLabel = (t: T, mode: AudienceMode): string =>
  ({
    LIVE: t('marketing.audiences.mode.live'),
    FIXED: t('marketing.audiences.mode.fixed'),
    GROWING: t('marketing.audiences.mode.growing'),
  })[mode];

export const modeText = (t: T, mode: AudienceMode): string =>
  ({
    LIVE: t('marketing.audiences.mode.liveText'),
    FIXED: t('marketing.audiences.mode.fixedText'),
    GROWING: t('marketing.audiences.mode.growingText'),
  })[mode];

/** "Fixed on …" / "New matches last added …", or nothing for a live list. */
export function syncedText(t: T, mode: AudienceMode, date: string): string {
  if (!date) return '';
  if (mode === 'FIXED') return t('marketing.audiences.mode.fixedOn', { vars: { date } });
  if (mode === 'GROWING') return t('marketing.audiences.mode.growingOn', { vars: { date } });
  return '';
}

export const modeOptions = (t: T) => AUDIENCE_MODES.map((value) => ({ value, label: modeLabel(t, value) }));
