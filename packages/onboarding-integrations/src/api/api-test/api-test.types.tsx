import { z } from 'zod';
import type { Translate } from '../../i18n';
import type { ApiParam } from '../../types';

/** True when the text is a JSON object — what testOnboardingApi accepts as its parameters. */
export function isJsonObject(text: string): boolean {
  try {
    const value: unknown = JSON.parse(text);
    return typeof value === 'object' && value !== null && !Array.isArray(value);
  } catch {
    return false;
  }
}

/** The Test API form: one JSON object of parameters, the same rule the server applies. */
export function makeApiTestSchema(t: Translate) {
  return z.object({
    params: z.string().refine((text) => text.trim() === '' || isJsonObject(text), t('onboardingIntegrations.api.paramsInvalid')),
  });
}

export type ApiTestValues = z.infer<ReturnType<typeof makeApiTestSchema>>;

/** A starting object with each parameter's name, so the tester only fills values in. */
export function paramsTemplate(params: readonly ApiParam[]): string {
  if (params.length === 0) return '{}';
  return JSON.stringify(Object.fromEntries(params.map((param) => [param.name, ''])), null, 2);
}
