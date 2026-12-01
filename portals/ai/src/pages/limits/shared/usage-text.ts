import type { useTranslation } from '@duncit/shell';
import { aiLimitUsd, aiTokens, aiUsd } from '@duncit/utils';
import type { Allowance } from '../queries';

type Translate = ReturnType<typeof useTranslation>['t'];
type Figures = Pick<Allowance, 'limit_usd' | 'limit_tokens' | 'used_usd' | 'used_tokens'>;

/** "$1.20 of $5", or only what is used when there is no dollar ceiling. */
export function usedText(row: Figures, t: Translate): string {
  if (row.limit_usd === null) return aiUsd(row.used_usd);
  return t('ai.limits.usedOf', { vars: { used: aiUsd(row.used_usd), limit: aiLimitUsd(row.limit_usd) } });
}

/** "1,200 of 5,000 tokens", or only what is used when there is no token ceiling. */
export function tokensText(row: Figures, t: Translate): string {
  if (row.limit_tokens === null) return aiTokens(row.used_tokens);
  return t('ai.limits.usedOf', { vars: { used: aiTokens(row.used_tokens), limit: aiTokens(row.limit_tokens) } });
}
