import { AI_PERIOD_KEYS, aiLimitUsd, aiTokens, aiUsd, aiUsdLeft, type AiLimitNotice, type AiUsageLine, type AiUsageRequest, type MyAiUsageView } from './ai-limits';

/**
 * The sentences of the AI usage page and the "limit reached" dialog, built once
 * from the figures so MUI (mWeb, the portals) and Tamagui (native, the CRM app)
 * print exactly the same ones.
 */

/** The surface's translator. The copy is `aiLimits.*`, which every surface ships. */
export type AiLimitsTranslate = (key: string, options?: { vars?: Record<string, string | number>; count?: number }) => string;

/** "$1.20 of $5 used this month", or only what is used when there is no ceiling. */
export function aiUsageHeadline(usage: MyAiUsageView, t: AiLimitsTranslate): string {
  const period = t(AI_PERIOD_KEYS[usage.period]);
  const used = aiUsd(usage.used_usd);
  if (usage.limit_usd === null) return t('aiLimits.page.usedNoLimit', { vars: { used, period } });
  return t('aiLimits.page.used', { vars: { used, limit: aiLimitUsd(usage.limit_usd), period } });
}

/** The smaller facts under the meter, each only when it says something. */
export function aiUsageFacts(usage: MyAiUsageView, t: AiLimitsTranslate, formatDateTime: (iso: string) => string): string[] {
  const left = aiUsdLeft(usage);
  const used = aiTokens(usage.used_tokens);
  const tokens =
    usage.limit_tokens === null
      ? t('aiLimits.page.tokensUsed', { vars: { used } })
      : t('aiLimits.page.tokens', { vars: { used, limit: aiTokens(usage.limit_tokens) } });
  return [
    ...(left === null ? [] : [t('aiLimits.page.left', { vars: { left: aiUsd(left) } })]),
    tokens,
    t('aiLimits.page.calls', { count: usage.calls }),
    ...(usage.bonus_usd > 0 ? [t('aiLimits.page.extra', { vars: { extra: aiLimitUsd(usage.bonus_usd) } })] : []),
    t('aiLimits.page.resets', { vars: { date: formatDateTime(usage.resets_at) } }),
  ];
}

/** One line of the breakdown: "$0.40 · 12 AI requests". */
export const aiUsageLineText = (line: AiUsageLine, t: AiLimitsTranslate): string =>
  `${aiUsd(line.cost_usd)} · ${t('aiLimits.page.calls', { count: line.calls })}`;

/** What was asked for, and, once approved, what was given. */
export function aiRequestAmounts(request: AiUsageRequest, t: AiLimitsTranslate): string {
  const asked = t('aiLimits.page.requested', { vars: { amount: aiLimitUsd(request.requested_usd) } });
  if (request.granted_usd === null) return asked;
  return `${asked} · ${t('aiLimits.page.granted', { vars: { amount: aiLimitUsd(request.granted_usd) } })}`;
}

/**
 * What the dialog says under its sentence: how much is used and when it starts
 * again. Nothing for AI an admin switched off — that has no end date — and
 * nothing the server did not say.
 */
export function aiNoticeFacts(notice: AiLimitNotice, t: AiLimitsTranslate, formatDateTime: (iso: string) => string): string[] {
  if (notice.reason === 'BLOCKED') return [];
  return [
    ...(notice.limit_usd === null ? [] : [t('aiLimits.dialog.used', { vars: { used: aiUsd(notice.used_usd), limit: aiLimitUsd(notice.limit_usd) } })]),
    ...(notice.resets_at === '' ? [] : [t('aiLimits.dialog.resets', { vars: { date: formatDateTime(notice.resets_at) } })]),
  ];
}
