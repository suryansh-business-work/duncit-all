import { z } from 'zod';
import type { Translator } from '@duncit/app-settings';
import { LEAD_TYPES, type CrmAudienceField } from '../types';
import { ruleProblem, problemText } from './rule-problem';

export const MAX_GROUPS = 10;
export const MAX_RULES = 20;
export const MAX_SEARCH = 200;

const ruleSchema = z.object({
  field: z.string(),
  op: z.string(),
  value: z.string(),
  values: z.array(z.string()),
});
const groupSchema = z.object({ match: z.enum(['ALL', 'ANY']), rules: z.array(ruleSchema) });

export type CrmRuleValues = z.infer<typeof ruleSchema>;
export type CrmGroupValues = z.infer<typeof groupSchema>;

/** The same rules the server holds a definition to, said beside the field they are about. */
export const crmAudienceSchema = (t: Translator['t'], fields: ReadonlyMap<string, CrmAudienceField>) =>
  z.object({
    lead_types: z.array(z.enum(LEAD_TYPES)).min(1, t('marketing.crmAudience.pickLeadType')),
    search: z.string().refine((search) => search.trim().length <= MAX_SEARCH, t('marketing.crmAudience.searchTooLong')),
    match: z.enum(['ALL', 'ANY']),
    groups: z
      .array(
        groupSchema.superRefine((group, ctx) => {
          if (group.rules.length > MAX_RULES) ctx.addIssue({ code: 'custom', path: ['rules'], message: t('marketing.crmAudience.tooManyRules') });
          for (const [r, rule] of group.rules.entries()) {
            const problem = ruleProblem(rule, fields.get(rule.field));
            if (problem) ctx.addIssue({ code: 'custom', path: ['rules', r, 'value'], message: problemText(t, problem) });
          }
        }),
      )
      .max(MAX_GROUPS, t('marketing.crmAudience.tooManyGroups')),
  });

export type CrmAudienceValues = z.infer<ReturnType<typeof crmAudienceSchema>>;

export const emptyRule = (): CrmRuleValues => ({ field: '', op: '', value: '', values: [] });
export const emptyGroup = (): CrmGroupValues => ({ match: 'ALL', rules: [emptyRule()] });
export const emptyCrmAudience = (): CrmAudienceValues => ({ lead_types: ['VENUE_LEAD'], search: '', match: 'ALL', groups: [] });

/** What the API takes. */
export const toDefinition = (values: CrmAudienceValues) => ({
  lead_types: values.lead_types,
  search: values.search.trim(),
  match: values.match,
  groups: values.groups
    .filter((group) => group.rules.length > 0)
    .map((group) => ({
      match: group.match,
      rules: group.rules.map((rule) => ({ field: rule.field, op: rule.op, value: rule.value.trim() || null, values: rule.values })),
    })),
});
