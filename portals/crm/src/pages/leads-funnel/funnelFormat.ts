import type { Translate } from '@duncit/shell';
import { crmFunnelPercent } from '@duncit/utils';

/** A 0..1 rate as "62%", or "Not enough data" when there was nothing to divide. */
export function percentText(t: Translate, rate: number | null | undefined): string {
  const value = crmFunnelPercent(rate);
  return value === null ? t('crmFunnel.common.noValue') : t('crmFunnel.common.percent', { vars: { value } });
}

/** A day count as "4 days", or "Not enough data". */
export function daysText(t: Translate, days: number | null | undefined): string {
  return typeof days === 'number' ? t('crmFunnel.common.days', { count: Math.round(days) }) : t('crmFunnel.common.noValue');
}

/** One decimal place, for averages and expected wins. */
export const oneDecimal = (value: number): number => Math.round(value * 10) / 10;
