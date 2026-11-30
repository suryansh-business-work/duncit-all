import type { Translator } from '@duncit/app-settings';
import { fieldLabel } from './field-labels';
import { opLabel, optionLabel } from './labels';
import type { StoredRuleGroup } from '../target-audience-page/helpers';
import type { CrmAudienceField } from './types';

type T = Translator['t'];
type Rule = StoredRuleGroup['rules'][number];

/** A saved filter in words: "City is any of Pune, Mumbai". */
export function ruleSummary(t: T, rule: Rule, fields: ReadonlyMap<string, CrmAudienceField>): string {
  const field = fields.get(rule.field);
  const name = fieldLabel(t, field ?? { key: rule.field, label: '' });
  const values = rule.values
    .filter(Boolean)
    .map((value) => optionLabel(t, field, field?.options.find((option) => option.value === value) ?? { value, label: value }));
  const against = values.length > 0 ? values.join(', ') : (rule.value ?? '');
  return [name, opLabel(t, rule.op), against].filter(Boolean).join(' ');
}

const joinerOf = (t: T, match: string | undefined): string => (match === 'ANY' ? t('marketing.crmAudience.or') : t('marketing.crmAudience.and'));

/** A whole group in words, joined the way it is matched. */
export const groupSummary = (t: T, group: StoredRuleGroup, fields: ReadonlyMap<string, CrmAudienceField>): string =>
  group.rules.map((rule) => ruleSummary(t, rule, fields)).join(` ${joinerOf(t, group.match)} `);

/** Every group in words, each after the first led by how it joins the ones before it. */
export const groupSummaries = (t: T, match: string | undefined, groups: readonly StoredRuleGroup[], fields: ReadonlyMap<string, CrmAudienceField>): string[] =>
  groups.map((group, index) => {
    const summary = groupSummary(t, group, fields);
    return index > 0 ? `${joinerOf(t, match)} ${summary}` : summary;
  });
