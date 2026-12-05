import { z } from 'zod';
import { DEFAULT_TAKEOVER_HOURS, MAX_TAKEOVER_HOURS } from '@duncit/automation-builder';
import type { useTranslation } from '@duncit/app-settings';

type Translate = ReturnType<typeof useTranslation>['t'];

/** The server keeps this much of a pause's reason (`pauseChat` in bot.state.ts). */
export const PAUSE_REASON_MAX = 200;
/** The shortest pause, in hours; the longest is the builder's MAX_TAKEOVER_HOURS (the server's). */
export const PAUSE_HOURS_MIN = 1;

/** Keep every bot quiet with one person at one number: 1 to 168 whole hours, and an optional reason. */
export const buildPauseChatSchema = (t: Translate) => {
  const hoursMessage = t('agents.whatsappBots.pause.hoursInvalid', { vars: { min: PAUSE_HOURS_MIN, max: MAX_TAKEOVER_HOURS } });
  return z.object({
    hours: z.coerce.number(hoursMessage).int(hoursMessage).min(PAUSE_HOURS_MIN, hoursMessage).max(MAX_TAKEOVER_HOURS, hoursMessage),
    reason: z
      .string()
      .trim()
      .max(PAUSE_REASON_MAX, t('agents.whatsappBots.pause.reasonMax', { vars: { max: PAUSE_REASON_MAX } })),
  });
};

export interface PauseChatFormValues {
  hours: number;
  reason: string;
}

export const pauseChatDefaults: PauseChatFormValues = { hours: DEFAULT_TAKEOVER_HOURS, reason: '' };

export interface PauseChatFormProps {
  open: boolean;
  /** Who the pause is with, for the title (their name or number). */
  contact: string;
  submitting?: boolean;
  onClose: () => void;
  onSubmit: (values: PauseChatFormValues) => void | Promise<void>;
}
