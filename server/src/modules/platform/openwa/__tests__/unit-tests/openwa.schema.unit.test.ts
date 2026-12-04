import { buildASTSchema, isInputObjectType, isObjectType, parse, validate, type GraphQLObjectType } from 'graphql';
import { READ_DOC, WRITE_DOC } from '@microservices/mcp/tools/openwa/openwa.shared';
import { openwaResolvers } from '../../openwa.resolver';
import { openwaTypeDefs } from '../../openwa.schema';
import { settingsInput } from '../../openwa.settings';

/** The OpenWA API contract: every field the resolvers serve, the inputs the server checks, and the MCP operations. */
const schema = buildASTSchema(parse(`type Query { _empty: String } type Mutation { _empty: String } ${openwaTypeDefs}`));
const fieldsOf = (name: string) => {
  const type = schema.getType(name);
  if (!isObjectType(type) && !isInputObjectType(type)) throw new Error(`${name} is not an object type`);
  return Object.keys(type.getFields());
};

describe('openwaTypeDefs', () => {
  it('declares exactly the queries and mutations the resolvers serve', () => {
    expect(fieldsOf('Query').filter((f) => f !== '_empty').sort()).toEqual(Object.keys(openwaResolvers.Query).sort());
    expect(fieldsOf('Mutation').filter((f) => f !== '_empty').sort()).toEqual(Object.keys(openwaResolvers.Mutation).sort());
  });

  it('takes the same settings fields the server validates, no more and no fewer', () => {
    expect(fieldsOf('OpenWaSettingsInput').sort()).toEqual(Object.keys(settingsInput.shape).sort());
  });

  it('accepts the MCP tools’ read and write operations as written', () => {
    expect(validate(schema, READ_DOC)).toEqual([]);
    expect(validate(schema, WRITE_DOC)).toEqual([]);
  });

  it('needs a reason for a write and none for a read', () => {
    const reasonType = (root: GraphQLObjectType | null | undefined, field: string) => String(root?.getFields()[field].args.find((a) => a.name === 'reason')?.type);
    expect(reasonType(schema.getQueryType(), 'openwaRead')).toBe('String');
    expect(reasonType(schema.getMutationType(), 'openwaWrite')).toBe('String!');
  });
});
