import { z } from 'zod';
import { HTTPS_URL } from '@duncit/regex';
import type { Translate } from '../../i18n';
import { LIMITS } from '../../labels';
import type { CallbackHook } from '../../types';

/**
 * A callback hook: the same rules saveOnboardingCallbackHook applies — a name,
 * a public https:// address (the server also refuses private and local
 * addresses) and at least one known event.
 */
export function makeCallbackHookSchema(t: Translate, knownEvents: readonly string[]) {
  const ns = 'onboardingIntegrations.hookForm';
  return z.object({
    name: z
      .string()
      .trim()
      .min(1, t(`${ns}.nameRequired`))
      .max(LIMITS.nameMax, t(`${ns}.nameTooLong`, { vars: { max: LIMITS.nameMax } })),
    url: z.string().trim().regex(HTTPS_URL, t(`${ns}.urlInvalid`)),
    events: z
      .array(z.string().refine((event) => knownEvents.includes(event), t(`${ns}.eventsRequired`)))
      .min(1, t(`${ns}.eventsRequired`)),
    enabled: z.boolean(),
  });
}

export type CallbackHookValues = z.infer<ReturnType<typeof makeCallbackHookSchema>>;

export const hookValuesFrom = (hook: CallbackHook | null): CallbackHookValues =>
  hook ? { name: hook.name, url: hook.url, events: [...hook.events], enabled: hook.enabled } : { name: '', url: '', events: [], enabled: true };
