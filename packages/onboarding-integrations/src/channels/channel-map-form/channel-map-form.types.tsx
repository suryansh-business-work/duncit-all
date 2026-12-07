import { z } from 'zod';
import type { Translate } from '../../i18n';
import { LIMITS } from '../../labels';
import type { ChannelSettings } from '../../types';

/**
 * Event channels: the same rules saveOnboardingChannelSettings applies — a
 * message under the limit, a message before OpenWA is switched on for an
 * event, and the OpenWA number picked before any event uses it.
 */
export function makeChannelMapSchema(t: Translate) {
  const ns = 'onboardingIntegrations.channels';
  const row = z
    .object({
      event: z.string(),
      openwa: z.boolean(),
      openwa_text: z.string().max(LIMITS.messageMax, t(`${ns}.messageTooLong`, { vars: { max: LIMITS.messageMax } })),
    })
    .refine((value) => !value.openwa || value.openwa_text.trim() !== '', { message: t(`${ns}.messageRequired`), path: ['openwa_text'] });
  return z
    .object({ openwa_account: z.string(), events: z.array(row) })
    .refine((value) => !value.events.some((event) => event.openwa) || value.openwa_account.trim() !== '', {
      message: t(`${ns}.accountRequired`),
      path: ['openwa_account'],
    });
}

export type ChannelMapValues = z.infer<ReturnType<typeof makeChannelMapSchema>>;

export const channelValuesFrom = (settings: ChannelSettings): ChannelMapValues => ({
  openwa_account: settings.openwa_account,
  events: settings.events.map(({ event, openwa, openwa_text }) => ({ event, openwa, openwa_text })),
});
