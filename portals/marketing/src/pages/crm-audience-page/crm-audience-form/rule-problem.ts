import type { Translator } from '@duncit/app-settings';
import type { CrmAudienceField } from '../types';
import type { CrmRuleValues } from './crm-audience.types';

export type RuleProblem = 'field' | 'op' | 'values' | 'text' | 'number' | 'numbers' | 'dates' | 'days' | 'near';

const MAX_DAYS = 3650;
const RADIUS = { min: 0.5, max: 50 };

const isNumber = (raw: string | undefined): boolean => Boolean(raw?.trim()) && Number.isFinite(Number(raw));

function daysProblem(raw: string): RuleProblem | null {
  const days = Number(raw);
  return isNumber(raw) && Number.isInteger(days) && days >= 1 && days <= MAX_DAYS ? null : 'days';
}

function betweenProblem(kind: CrmAudienceField['kind'], [low, high]: readonly string[]): RuleProblem | null {
  if (kind === 'NUMBER') return isNumber(low) && isNumber(high) && Number(low) <= Number(high) ? null : 'numbers';
  // yyyy-MM-dd, so text order is date order.
  return low && high && low <= high ? null : 'dates';
}

function nearProblem([city, , km]: readonly string[]): RuleProblem | null {
  const radius = Number(km);
  return city?.trim() && isNumber(km) && radius >= RADIUS.min && radius <= RADIUS.max ? null : 'near';
}

/** What still has to be filled in before this filter means something, or null when it does. */
export function ruleProblem(rule: CrmRuleValues, field: CrmAudienceField | undefined): RuleProblem | null {
  if (!field) return 'field';
  if (!field.ops.includes(rule.op)) return 'op';
  switch (rule.op) {
    case 'in':
    case 'not_in':
      return rule.values.length > 0 ? null : 'values';
    case 'contains':
    case 'not_contains':
      return rule.value.trim() ? null : 'text';
    case 'gte':
    case 'lte':
      return isNumber(rule.value) ? null : 'number';
    case 'last_days':
    case 'not_last_days':
    case 'next_days':
      return daysProblem(rule.value);
    case 'between':
      return betweenProblem(field.kind, rule.values);
    case 'near':
      return nearProblem(rule.values);
    default:
      return null;
  }
}

export const problemText = (t: Translator['t'], problem: RuleProblem): string =>
  ({
    field: t('marketing.crmAudience.errors.field'),
    op: t('marketing.crmAudience.errors.op'),
    values: t('marketing.crmAudience.errors.values'),
    text: t('marketing.crmAudience.errors.text'),
    number: t('marketing.crmAudience.errors.number'),
    numbers: t('marketing.crmAudience.errors.numbers'),
    dates: t('marketing.crmAudience.errors.dates'),
    days: t('marketing.crmAudience.errors.days'),
    near: t('marketing.crmAudience.errors.near'),
  })[problem];
