import { z } from 'zod';
import { format, isValid } from 'date-fns';
import type { Translate } from '@duncit/shell';
import { CHAT_PERIODS } from './copy';
import type { SocialChatPeriod, SocialChatPeriodInput } from './queries';

/** Which days a review or an export covers, as its form holds them. */
export interface PeriodValues {
  period: SocialChatPeriod;
  from: Date | null;
  to: Date | null;
}

/** The day as the server takes it; the calendar day that was picked, whatever the zone. */
const DAY = 'yyyy-MM-dd';

export const blankPeriod = (): PeriodValues => ({ period: 'TODAY', from: null, to: null });

/** The period, with both ends of a custom one picked and in order. */
export const periodShape = {
  period: z.enum(CHAT_PERIODS as [SocialChatPeriod, ...SocialChatPeriod[]]),
  from: z.date().nullable(),
  to: z.date().nullable(),
};

const missing = (date: Date | null): boolean => date === null || !isValid(date);

export function checkPeriod(values: PeriodValues, ctx: z.RefinementCtx, t: Translate): void {
  if (values.period !== 'CUSTOM') return;
  for (const path of ['from', 'to'] as const) {
    if (missing(values[path])) ctx.addIssue({ code: 'custom', path: [path], message: t('marketing.chats.dateRequired') });
  }
  if (values.from && values.to && values.to < values.from) {
    ctx.addIssue({ code: 'custom', path: ['to'], message: t('marketing.chats.dateOrder') });
  }
}

export function periodInput({ period, from, to }: PeriodValues): SocialChatPeriodInput {
  return period === 'CUSTOM' && from && to ? { period, from: format(from, DAY), to: format(to, DAY) } : { period };
}
