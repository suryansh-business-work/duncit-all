import { inSequence } from '@utils/in-sequence';
import { ANSWERS } from './crmAudience.conditions';
import type { FieldDef } from './crmAudience.fields';
import { LookupCache } from './crmAudience.lookups';
import { plainFilter } from './crmAudience.plain';
import { SOURCES } from './crmAudience.source';
import { fieldMap } from './crmAudience.validate';
import { waFilter } from './crmAudience.wa';
import {
  EVERYTHING,
  NOTHING,
  allOf,
  anyOf,
  type AudienceLeadType,
  type CrmAudienceDefinition,
  type CrmAudienceGroup,
  type CrmAudienceRule,
  type Filter,
  type RuleMatch,
} from './crmAudience.types';

const join = (match: RuleMatch, filters: readonly Filter[]): Filter => (match === 'ANY' ? anyOf(filters) : allOf(filters));

/** A field only some lead types have narrows those and leaves the others alone. */
const appliesTo = (def: FieldDef, type: AudienceLeadType): boolean => !def.lead_types || def.lead_types.includes(type);

/** One filter, as what it means for one lead type. */
function ruleFilter(def: FieldDef, rule: CrmAudienceRule, type: AudienceLeadType, cache: LookupCache): Filter | Promise<Filter> {
  if (type === 'WA_USER_LEAD') return waFilter(def, rule, cache);
  return def.path ? plainFilter(def, rule) : ANSWERS[def.key](rule, { type, cache });
}

type Fields = ReadonlyMap<string, FieldDef>;

/** A filter, or null when it says nothing about this lead type. */
async function ruleFor(rule: CrmAudienceRule, fields: Fields, type: AudienceLeadType, cache: LookupCache): Promise<Filter | null> {
  const def = fields.get(rule.field);
  // A custom field switched off since the list was saved stops narrowing nobody by accident: it matches no one.
  if (!def) return NOTHING;
  return appliesTo(def, type) ? await ruleFilter(def, rule, type, cache) : null;
}

async function groupFilter(group: CrmAudienceGroup, fields: Fields, type: AudienceLeadType, cache: LookupCache): Promise<Filter[]> {
  const read = await inSequence(group.rules, (rule) => ruleFor(rule, fields, type, cache));
  const filters = read.filter((filter) => filter !== null);
  return filters.length > 0 ? [join(group.match, filters)] : [];
}

/** The groups as one filter, and the search beside them: both are needed, whatever joins the groups. */
async function typeFilter(definition: CrmAudienceDefinition, fields: Fields, type: AudienceLeadType, cache: LookupCache): Promise<Filter> {
  const groups = (await inSequence(definition.groups, (group) => groupFilter(group, fields, type, cache))).flat();
  const parts = groups.length > 0 ? [join(definition.match, groups)] : [];
  if (definition.search) parts.unshift(SOURCES[type].search(definition.search));
  return parts.length > 0 ? allOf(parts) : EVERYTHING;
}

/**
 * The Mongo filter one definition means for each of its lead types.
 *
 * For an aggregation's `$match` only: the server runs mongoose with strictQuery
 * on, which would silently drop the paths a lead kind does not have.
 */
export async function compileDefinition(definition: CrmAudienceDefinition): Promise<Map<AudienceLeadType, Filter>> {
  const fields = await fieldMap();
  const cache = new LookupCache();
  const compiled = await inSequence(definition.lead_types, async (type): Promise<[AudienceLeadType, Filter]> => [type, await typeFilter(definition, fields, type, cache)]);
  return new Map(compiled);
}
