import { Kind, type FieldDefinitionNode, type InputObjectTypeDefinitionNode, type ObjectTypeExtensionNode } from 'graphql';
import { LEAD_FILTER_FIELDS } from '../../whatsapp.filters';
import { waLeadOpsTypeDefs } from '../../whatsapp.ops.schema';

/** The API's own words: the MCP tools read them to know what each operation and field is. */
const operations = waLeadOpsTypeDefs.definitions
  .filter((def): def is ObjectTypeExtensionNode => def.kind === Kind.OBJECT_TYPE_EXTENSION)
  .flatMap((def) => def.fields ?? []);
const input = (name: string) =>
  waLeadOpsTypeDefs.definitions.find((def): def is InputObjectTypeDefinitionNode => def.kind === Kind.INPUT_OBJECT_TYPE_DEFINITION && def.name.value === name);

describe('the WhatsApp lead operations', () => {
  it('each say what they do', () => {
    const silent = operations.filter((op: FieldDefinitionNode) => !op.description?.value).map((op) => op.name.value);
    expect(operations.length).toBeGreaterThan(30);
    expect(silent).toEqual([]);
  });

  it('name every field a filter rule may use, and no other', () => {
    const words = input('WaFilterRuleInput')?.fields?.find((field) => field.name.value === 'field')?.description?.value ?? '';
    const named = words.replace('The lead field, one of: ', '').replace('.', '').split(', ');
    expect(named).toEqual(Object.keys(LEAD_FILTER_FIELDS));
  });

  it('explain each sending limit a person may set', () => {
    const silent = (input('WaSafetyInput')?.fields ?? []).filter((field) => !field.description?.value).map((field) => field.name.value);
    expect(silent).toEqual([]);
  });
});
