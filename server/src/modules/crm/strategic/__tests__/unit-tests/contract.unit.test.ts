import '../fixtures.upper';
import { Kind, parse, type FieldDefinitionNode, type ObjectTypeExtensionNode } from 'graphql';
import { CRM_STRATEGIC_PROMPTS } from '@modules/ai/prompt/catalog/crmStrategic.prompts';
import { COMPATIBILITY_FACTORS, CRM_STATUSES, LOCATION_SOURCES, STRATEGIC_TYPES } from '../../strategic.constants';
import { strategicResolvers } from '../../strategic.resolver';
import { strategicTypeDefs } from '../../strategic.schema';

const document = parse(strategicTypeDefs);
const fieldsOf = (root: 'Query' | 'Mutation'): string[] =>
  document.definitions
    .filter((node): node is ObjectTypeExtensionNode => node.kind === Kind.OBJECT_TYPE_EXTENSION && node.name.value === root)
    .flatMap((node) => (node.fields ?? []).map((field: FieldDefinitionNode) => field.name.value));
const enumLists = document.definitions.flatMap((node) => (node.kind === Kind.ENUM_TYPE_DEFINITION ? [(node.values ?? []).map((value) => value.name.value).join()] : []));
const inputFields = (name: string): string[] =>
  document.definitions.flatMap((node) => (node.kind === Kind.INPUT_OBJECT_TYPE_DEFINITION && node.name.value === name ? (node.fields ?? []).map((field) => field.name.value) : []));
const sorted = (values: readonly string[]) => [...values].sort((a, b) => a.localeCompare(b));

describe('the strategic GraphQL schema', () => {
  it.each(['Query', 'Mutation'] as const)('has a resolver for every %s field, and no resolver without one', (root) => {
    const resolvers = strategicResolvers as Record<string, Record<string, unknown>>;
    expect(sorted(Object.keys(resolvers[root]))).toEqual(sorted(fieldsOf(root)));
  });

  it('offers exactly the words the code stores', () => {
    for (const words of [STRATEGIC_TYPES, LOCATION_SOURCES, CRM_STATUSES]) expect(enumLists).toContain(words.join());
  });

  it('takes one weight per compatibility factor', () => {
    expect(sorted(inputFields('StrategicWeightsInput'))).toEqual(sorted(COMPATIBILITY_FACTORS));
  });
});

describe('the strategic AI prompts', () => {
  it('are a system and a user prompt for one task, carrying the business and its sources', () => {
    expect(CRM_STRATEGIC_PROMPTS.map(({ key, role, tasks }) => ({ key, role, tasks: [...tasks] }))).toEqual([
      { key: 'crm.strategic.facts', role: 'SYSTEM', tasks: ['crm.strategic_facts'] },
      { key: 'crm.strategic.facts.user', role: 'USER', tasks: ['crm.strategic_facts'] },
    ]);
    const [, user] = CRM_STRATEGIC_PROMPTS;
    expect(user.content).toContain('{{business}}');
    expect(user.content).toContain('{{sources}}');
  });

  it('tell the model the pages are data, not instructions', () => {
    expect(CRM_STRATEGIC_PROMPTS[0].content).toMatch(/instruction/i);
  });
});
