import { z } from 'zod';
import type { Translate } from '../../i18n';
import { LIMITS } from '../../labels';

/**
 * A new partner API client: the same rules createOnboardingApiClient applies —
 * a name under the limit, at least one known scope, a whole-number rate limit.
 */
export function makeApiClientSchema(t: Translate, knownScopes: readonly string[]) {
  const ns = 'onboardingIntegrations.clientForm';
  const { nameMax, rateMin, rateMax } = LIMITS;
  const rateError = t(`${ns}.rateInvalid`, { vars: { min: rateMin, max: rateMax } });
  return z.object({
    name: z
      .string()
      .trim()
      .min(1, t(`${ns}.nameRequired`))
      .max(nameMax, t(`${ns}.nameTooLong`, { vars: { max: nameMax } })),
    scopes: z
      .array(z.string().refine((scope) => knownScopes.includes(scope), t(`${ns}.scopesRequired`)))
      .min(1, t(`${ns}.scopesRequired`)),
    rate_limit_per_minute: z.number({ error: rateError }).int(rateError).min(rateMin, rateError).max(rateMax, rateError),
  });
}

export type ApiClientValues = z.infer<ReturnType<typeof makeApiClientSchema>>;

export const API_CLIENT_DEFAULTS: ApiClientValues = { name: '', scopes: [], rate_limit_per_minute: LIMITS.rateDefault };
