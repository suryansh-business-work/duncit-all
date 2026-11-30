import type { CrmLeadEntityType } from '@modules/crm/crm/crm.constants';
import { ANSWERS, type ConditionContext } from './crmAudience.conditions';
import type { FieldDef } from './crmAudience.fields';
import { LookupCache } from './crmAudience.lookups';
import { plainFilter } from './crmAudience.plain';
import { fieldMap } from './crmAudience.validate';
import { allOf, anyOf, type CrmAudienceDefinition, type CrmAudienceGroup, type Filter, type RuleMatch } from './crmAudience.types';

const join = (match: RuleMatch, filters: readonly Filter[]): Filter => (match === 'ANY' ? anyOf(filters) : allOf(filters));

/** A field only some lead types have narrows those and leaves the others alone. */
const appliesTo = (def: FieldDef, type: CrmLeadEntityType): boolean => !def.lead_types || def.lead_types.includes(type);

async function groupFilter(group: CrmAudienceGroup, fields: ReadonlyMap<string, FieldDef>, ctx: ConditionContext): Promise<Filter | null> {
  const filters: Filter[] = [];
  for (const rule of group.rules) {
    const def = fields.get(rule.field);
    // A custom field switched off since the list was saved stops narrowing nobody by accident: it matches no one.
    if (!def) filters.push({ _id: { $in: [] } });
    else if (appliesTo(def, ctx.type)) filters.push(def.path ? plainFilter(def, rule) : await ANSWERS[def.key](rule, ctx));
  }
  return filters.length > 0 ? join(group.match, filters) : null;
}

/**
 * The Mongo filter one definition means for each of its lead types.
 *
 * For an aggregation's `$match` only: the server runs mongoose with strictQuery
 * on, which would silently drop the paths a lead kind does not have.
 */
export async function compileDefinition(definition: CrmAudienceDefinition): Promise<Map<CrmLeadEntityType, Filter>> {
  const fields = await fieldMap();
  const cache = new LookupCache();
  const compiled = new Map<CrmLeadEntityType, Filter>();
  for (const type of definition.lead_types) {
    const groups: Filter[] = [];
    for (const group of definition.groups) {
      const filter = await groupFilter(group, fields, { type, cache });
      if (filter) groups.push(filter);
    }
    compiled.set(type, groups.length > 0 ? join(definition.match, groups) : {});
  }
  return compiled;
}
