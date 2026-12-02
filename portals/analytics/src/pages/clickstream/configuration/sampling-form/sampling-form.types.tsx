import { z } from 'zod';
import type { ClickstreamSamplingInput } from '@duncit/gql-types';
import { MAX_REASON, MIN_REASON } from '../../common/reason-form';
import { numberOrBlank } from '../../common/zod';

/** '' samples the default for everybody; a scope samples only what it matches, as a rule. */
export const SAMPLING_SCOPES = ['', 'PLATFORM', 'APP_VERSION', 'SEGMENT'] as const;
export type SamplingScope = (typeof SAMPLING_SCOPES)[number];

export const SAMPLING_SCOPE_LABEL: Record<SamplingScope, string> = {
  '': 'analytics.clickstream.sampling.scopeDefault',
  PLATFORM: 'analytics.clickstream.rules.scopePlatform',
  APP_VERSION: 'analytics.clickstream.rules.scopeVersion',
  SEGMENT: 'analytics.clickstream.rules.scopeSegment',
};

export interface SamplingMessages {
  rateRange: string;
  rateRequired: string;
  scopedRate: string;
  matchRequired: string;
  reasonRequired: string;
  reasonTooLong: string;
}

const inRange = (value: number) => Number.isNaN(value) || (value >= 0 && value <= 1);

export const samplingSchema = (messages: SamplingMessages) =>
  z
    .object({
      scope: z.enum(SAMPLING_SCOPES),
      match: z.string().trim(),
      sample_rate: numberOrBlank(),
      replay_sample_rate: numberOrBlank(),
      expires_at: z.date().nullable(),
      reason: z.string().trim().min(MIN_REASON, messages.reasonRequired).max(MAX_REASON, messages.reasonTooLong),
    })
    .superRefine((values, ctx) => {
      const fail = (path: string, message: string) => ctx.addIssue({ code: 'custom', path: [path], message });
      if (!inRange(values.sample_rate)) fail('sample_rate', messages.rateRange);
      if (!inRange(values.replay_sample_rate)) fail('replay_sample_rate', messages.rateRange);
      if (Number.isNaN(values.sample_rate) && Number.isNaN(values.replay_sample_rate)) fail('sample_rate', messages.rateRequired);
      if (values.scope) {
        if (!values.match) fail('match', messages.matchRequired);
        if (Number.isNaN(values.sample_rate)) fail('sample_rate', messages.scopedRate);
      }
    });

export type SamplingValues = z.infer<ReturnType<typeof samplingSchema>>;

export const samplingDefaults = (sampleRate: number, replayRate: number): SamplingValues => ({
  scope: '',
  match: '',
  sample_rate: sampleRate,
  replay_sample_rate: replayRate,
  expires_at: null,
  reason: '',
});

export function toSamplingInput(values: SamplingValues): ClickstreamSamplingInput {
  return {
    sample_rate: Number.isNaN(values.sample_rate) ? null : values.sample_rate,
    replay_sample_rate: Number.isNaN(values.replay_sample_rate) ? null : values.replay_sample_rate,
    scope: values.scope || null,
    match: values.scope ? values.match : null,
    expires_at: values.expires_at?.toISOString() ?? null,
    reason: values.reason.trim(),
  };
}
