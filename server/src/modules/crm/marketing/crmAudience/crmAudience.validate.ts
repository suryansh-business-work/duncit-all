import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import { NEARBY_RADIUS_KM } from '@modules/crm/leadGeo/leadGeo.nearby';
import { CRM_AUDIENCE_FIELDS, type FieldDef } from './crmAudience.fields';
import { customFields } from './crmAudience.custom';
import { areaCentre } from './crmAudience.lookups';
import { inSequence } from '@utils/in-sequence';
import {
  AUDIENCE_LEAD_TYPES,
  LIMITS,
  NONE_OPTION,
  OPS_BY_KIND,
  RULE_MATCHES,
  isLeadType,
  type AudienceLeadType,
  type CrmAudienceDefinition,
  type CrmAudienceRule,
  type RuleMatch,
} from './crmAudience.types';

/**
 * A definition is refused rather than repaired: a filter that cannot be read is
 * a filter the marketer believes is working, and dropping it would widen the
 * audience without a word.
 */

export interface DefinitionInput {
  lead_types?: readonly string[] | null;
  search?: string | null;
  match?: string | null;
  groups?: readonly ({ match?: string | null; rules?: readonly CrmAudienceRule[] | null } | null)[] | null;
}

export const refuse = (message: string, field?: string): never => {
  throw new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT', ...(field ? { field } : {}) } });
};

/** Every field there is: the built-in ones and the CRM's own custom ones. */
export async function fieldMap(): Promise<Map<string, FieldDef>> {
  const custom = await customFields();
  return new Map([...CRM_AUDIENCE_FIELDS, ...custom].map((def) => [def.key, def]));
}

function matchOf(raw: string | null | undefined): RuleMatch {
  return RULE_MATCHES.find((match) => match === (raw ?? 'ALL')) ?? refuse('Match must be ALL or ANY');
}

function leadTypes(raw: readonly string[] | null | undefined): AudienceLeadType[] {
  const picked = AUDIENCE_LEAD_TYPES.filter((type) => raw?.includes(type));
  if (picked.length === 0) refuse('Pick at least one lead type', 'lead_types');
  if (raw?.some((type) => !isLeadType(type))) refuse('Unknown lead type', 'lead_types');
  return picked;
}

/** The free text a list is narrowed by, of either kind. */
export function cleanSearch(raw: string | null | undefined): string {
  const search = raw?.trim() ?? '';
  if (search.length > LIMITS.text) refuse(`Keep the search under ${LIMITS.text} characters`, 'search');
  return search;
}

const isNumber = (raw: string | null | undefined): boolean => Boolean(raw?.trim()) && Number.isFinite(Number(raw));
/** A day as the comparison reads it: yyyy-MM-dd, alone or at the start of a timestamp. */
const ISO_DAY = /^\d{4}-\d{2}-\d{2}/;
const isDate = (raw: string | undefined): boolean => raw !== undefined && ISO_DAY.test(raw) && !Number.isNaN(new Date(raw).getTime());

/** What is wrong with the value a rule carries, or '' when it is usable. */
function valueProblem(def: FieldDef, rule: CrmAudienceRule): string {
  const list = rule.values ?? [];
  if (list.length > LIMITS.values) return `pick at most ${LIMITS.values} values`;
  if ([rule.value ?? '', ...list].some((value) => value.length > LIMITS.text)) return `keep each value under ${LIMITS.text} characters`;
  switch (rule.op) {
    case 'in':
    case 'not_in':
      if (list.length === 0) return 'pick at least one value';
      if (def.objectId && list.some((id) => id !== NONE_OPTION && !Types.ObjectId.isValid(id))) return 'pick a value from the list';
      return '';
    case 'contains':
    case 'not_contains':
      return rule.value?.trim() ? '' : 'type what to look for';
    case 'gte':
    case 'lte':
      return isNumber(rule.value) ? '' : 'enter a number';
    case 'last_days':
    case 'not_last_days':
    case 'next_days': {
      const days = Number(rule.value);
      return isNumber(rule.value) && Number.isInteger(days) && days >= 1 && days <= LIMITS.days ? '' : `enter a whole number of days from 1 to ${LIMITS.days}`;
    }
    case 'between':
      return betweenProblem(def, list);
    case 'near':
      return nearProblem(list);
    default:
      return '';
  }
}

function betweenProblem(def: FieldDef, [low, high]: readonly string[]): string {
  if (def.kind === 'NUMBER') {
    if (!isNumber(low) || !isNumber(high)) return 'enter both numbers';
    return Number(low) <= Number(high) ? '' : 'the first number must not be above the second';
  }
  if (!isDate(low) || !isDate(high)) return 'pick both dates';
  return new Date(low) <= new Date(high) ? '' : 'the first date must not be after the second';
}

function nearProblem([city, , km]: readonly string[]): string {
  if (!city?.trim()) return 'pick a city';
  const radius = Number(km);
  const { min, max } = NEARBY_RADIUS_KM;
  return isNumber(km) && radius >= min && radius <= max ? '' : `enter a distance from ${min} to ${max} km`;
}

/** Every place a filter measures from must be on the map, or the audience would be empty without a word. */
async function assertPlaces(groups: CrmAudienceDefinition['groups']): Promise<void> {
  const near = groups.flatMap((group, g) =>
    group.rules.flatMap((rule, r) => (rule.op === 'near' && rule.values ? [{ where: `Group ${g + 1}, filter ${r + 1}`, place: rule.values }] : []))
  );
  await inSequence(near, async ({ where, place: [city, area] }) => {
    if (!(await areaCentre(city, area))) refuse(`${where}: that place cannot be put on the map yet`, 'groups');
  });
}

/** A definition every part of which the compiler can answer. */
export async function cleanDefinition(input: DefinitionInput): Promise<CrmAudienceDefinition> {
  const fields = await fieldMap();
  const groups = (input.groups ?? []).flatMap((group) => (group?.rules?.length ? [{ match: group.match, rules: group.rules }] : []));
  if (groups.length > LIMITS.groups) refuse(`Use at most ${LIMITS.groups} groups of filters`, 'groups');
  const definition: CrmAudienceDefinition = {
    lead_types: leadTypes(input.lead_types),
    search: cleanSearch(input.search),
    match: matchOf(input.match),
    groups: groups.map(({ match, rules }, g) => ({ match: matchOf(match), rules: cleanRules(rules, g, fields) })),
  };
  await assertPlaces(definition.groups);
  return definition;
}

function cleanRules(rules: readonly CrmAudienceRule[], g: number, fields: ReadonlyMap<string, FieldDef>): CrmAudienceRule[] {
  if (rules.length > LIMITS.rules) refuse(`Group ${g + 1}: use at most ${LIMITS.rules} filters`, 'groups');
  return rules.map((rule, r) => {
    const where = `Group ${g + 1}, filter ${r + 1}`;
    const def = fields.get(rule.field);
    if (!def) return refuse(`${where}: that filter no longer exists`, 'groups');
    if (!OPS_BY_KIND[def.kind].includes(rule.op)) refuse(`${where}: pick how to compare it`, 'groups');
    const problem = valueProblem(def, rule);
    if (problem) refuse(`${where}: ${problem}`, 'groups');
    return { field: rule.field, op: rule.op, value: rule.value?.trim() ?? null, values: rule.values ?? [] };
  });
}
