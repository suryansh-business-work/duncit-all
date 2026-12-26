/** What agents are told about the boost tools matches the API they call. */
import { Kind, type FieldDefinitionNode, type ObjectTypeExtensionNode } from 'graphql';
import { SOCIAL_BOOST_DOCS } from '../../../../../../../microservices/mcp/catalog/docs/social-boost.docs';
import { socialBoostTypeDefs } from '../../boost.schema';

const operations = new Map<string, FieldDefinitionNode>(
  socialBoostTypeDefs.definitions
    .filter((d): d is ObjectTypeExtensionNode => d.kind === Kind.OBJECT_TYPE_EXTENSION)
    .flatMap((type) => (type.fields ?? []).map((field) => [`${type.name.value.toUpperCase()}:${field.name.value}`, field] as const))
);

it('describes every operation, and no other', () => {
  expect(Object.keys(SOCIAL_BOOST_DOCS).sort()).toEqual([...operations.keys()].sort());
});

it('names only arguments the operation takes', () => {
  for (const [key, doc] of Object.entries(SOCIAL_BOOST_DOCS)) {
    const taken = (operations.get(key)?.arguments ?? []).map((argument) => argument.name.value);
    const described = Object.keys(doc.args ?? {}).map((path) => path.split(/[.[]/)[0]);
    expect(described.filter((name) => !taken.includes(name))).toEqual([]);
  }
});

it('warns that starting spends money', () => {
  expect(SOCIAL_BOOST_DOCS['MUTATION:startSocialBoost'].summary).toContain('SPENDS REAL MONEY');
});
