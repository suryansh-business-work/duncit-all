import { AI_LIMITS_BUNDLE, createTranslator, flattenCatalogue } from '@duncit/i18n';
import {
  aiLimitCopyKeys,
  aiLimitInResponse,
  aiNoticeFacts,
  aiPercent,
  aiUsageFacts,
  aiUsageHeadline,
  aiUsageMessageKey,
  type MyAiUsageView,
} from '@duncit/utils';
import { defineDemo, type PackageDemo } from '../../types';

/** The shipped English — what a surface's t() answers before the server's copy arrives. */
export const { t: aiLimitsT } = createTranslator({ locale: 'en-IN', fallback: flattenCatalogue(AI_LIMITS_BUNDLE) });
export const demoDay = (iso: string) => iso.slice(0, 10);

type UsageMock = Pick<MyAiUsageView, 'limit_usd' | 'used_usd' | 'used_tokens' | 'calls' | 'bonus_usd' | 'state' | 'can_use' | 'stopped_by' | 'percent'>;

interface RefusalMock {
  scope: string;
  reason: string;
  limit_usd: number | null;
  used_usd: number;
  resets_at: string;
}

export const aiLimitsDemos: PackageDemo[] = [
  defineDemo<UsageMock>({
    id: 'ai-usage',
    title: 'ai-limits — a person’s own AI usage, in words',
    note:
      'Set limit_usd to null: the headline and the facts stop speaking of a limit. Set can_use to false with stopped_by "CHANNEL": the person’s own meter still has room, so the sentence says the budget here is used up. With stopped_by "USER" it says their own limit is. All four apps print exactly this.',
    mock: { limit_usd: 5, used_usd: 4.2, used_tokens: 812_000, calls: 64, bonus_usd: 0, state: 'NEAR', can_use: true, stopped_by: null, percent: 84 },
    compute: (mock) => {
      const usage: MyAiUsageView = {
        enabled: true, period: 'MONTH', resets_at: '2027-01-01T00:00:00.000Z', limit_tokens: null, stopped_name: 'mWeb',
        by_feature: [], by_app: [], by_device: [], subscription_calls: 0, pending_request: null, requests: [], ...mock,
      };
      return {
        Headline: aiUsageHeadline(usage, aiLimitsT),
        Bar: `${aiPercent(usage.percent)}%`,
        Sentence: aiLimitsT(aiUsageMessageKey(usage), { vars: { name: usage.stopped_name } }),
        Facts: aiUsageFacts(usage, aiLimitsT, demoDay),
      };
    },
  }),
  defineDemo<RefusalMock>({
    id: 'ai-limit-reached',
    title: 'ai-limits — what the "limit reached" dialog says',
    note:
      'The server puts this on the response of a refused AI call. Set scope to "CHANNEL" for a shared budget, or reason to "BLOCKED" for AI an admin switched off, which has no date to wait for. Misspell either one and the dialog falls back to the person’s own limit.',
    mock: { scope: 'USER', reason: 'USD', limit_usd: 5, used_usd: 5.01, resets_at: '2027-01-01T00:00:00.000Z' },
    compute: (mock) => {
      const notice = aiLimitInResponse({ data: null, extensions: { ai_limit: mock } });
      if (!notice) return { Dialog: 'closed' };
      const keys = aiLimitCopyKeys(notice);
      return { Title: aiLimitsT(keys.title), Body: aiLimitsT(keys.body), Facts: aiNoticeFacts(notice, aiLimitsT, demoDay) };
    },
  }),
];
