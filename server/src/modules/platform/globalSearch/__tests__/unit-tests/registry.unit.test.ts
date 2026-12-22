/**
 * Every provider names a `<name>Table` read and the fields it selects. These
 * checks run each one against the SDL the API really serves, so a renamed
 * table, a removed field or a table with a required argument fails here and not
 * in a person's search box.
 */
import { buildASTSchema, concatAST, parse, validate, type DocumentNode, type GraphQLSchema } from 'graphql';
import { typeDefsByModule } from '@modules/index';
import { PORTAL_REGISTRY } from '@modules/platform/portalMode/portalMode.registry';
// Read from the package source: the server does not depend on @duncit/i18n, so CI's server install has no copy of it.
import { GLOBAL_SEARCH_BUNDLE } from '../../../../../../../packages/i18n/src/bundles/global-search';
import { providerQueryText, documentFor } from '../../globalSearch.document';
import { SEARCH_PROVIDERS } from '../../globalSearch.registry';

const toDocument = (sdl: unknown): DocumentNode => (typeof sdl === 'string' ? parse(sdl) : (sdl as DocumentNode));

let schema: GraphQLSchema;
beforeAll(() => {
  schema = buildASTSchema(concatAST(Object.values(typeDefsByModule).map(toDocument)), { assumeValidSDL: true });
});

describe('SEARCH_PROVIDERS', () => {
  it('has unique provider keys and unique entity keys', () => {
    expect(new Set(SEARCH_PROVIDERS.map((p) => p.key)).size).toBe(SEARCH_PROVIDERS.length);
    expect(new Set(SEARCH_PROVIDERS.map((p) => p.entityKey)).size).toBe(SEARCH_PROVIDERS.length);
  });

  it('writes every key as <portal>.<entity> under a console that exists', () => {
    const portals = new Set(PORTAL_REGISTRY.map((portal) => portal.key));
    for (const provider of SEARCH_PROVIDERS) {
      expect(provider.key.startsWith(`${provider.portal}.`)).toBe(true);
      expect(portals.has(provider.portal)).toBe(true);
    }
  });

  it('refuses to load when two providers share a key, naming the key', () => {
    const twin = { ...SEARCH_PROVIDERS[0] };
    jest.isolateModules(() => {
      jest.doMock('../../providers/crm.providers', () => ({ CRM_SEARCH_PROVIDERS: [twin, twin] }));
      jest.doMock('../../providers/directory.providers', () => ({ DIRECTORY_SEARCH_PROVIDERS: [] }));
      jest.doMock('../../providers/operations.providers', () => ({ OPERATIONS_SEARCH_PROVIDERS: [] }));
      jest.doMock('../../providers/platform.providers', () => ({ PLATFORM_SEARCH_PROVIDERS: [] }));
      expect(() => require('../../globalSearch.registry')).toThrow(`Duplicate global search provider key(s): ${twin.key}`);
    });
    jest.dontMock('../../providers/crm.providers');
    jest.dontMock('../../providers/directory.providers');
    jest.dontMock('../../providers/operations.providers');
    jest.dontMock('../../providers/platform.providers');
  });

  it.each(SEARCH_PROVIDERS.map((p) => [p.key, p] as const))('%s reads a Table query that exists and validates', (_key, provider) => {
    expect(provider.table.endsWith('Table')).toBe(true);
    const field = schema.getQueryType()?.getFields()[provider.table];
    expect(field).toBeDefined();
    // The only argument is the optional table query, so the read needs nothing the search cannot supply.
    expect(field?.args.filter((arg) => String(arg.type).endsWith('!')).map((arg) => arg.name)).toEqual([]);
    expect(validate(schema, parse(providerQueryText(provider)))).toEqual([]);
    expect(documentFor(provider)).toBe(documentFor(provider));
  });

  it('selects nothing that could carry a secret, bank detail, ID number or message body', () => {
    const forbidden = /(password|secret|token|otp|pan_?number|aadhaar|account_?number|ifsc|upi|card_?number|cvv|salary|message_body|body_text)/i;
    const offenders = SEARCH_PROVIDERS.filter((p) => forbidden.test(p.select)).map((p) => `${p.key}: ${p.select}`);
    expect(offenders).toEqual([]);
  });

  it('has a heading translation for every entity key', () => {
    const entity = (GLOBAL_SEARCH_BUNDLE.shell as { globalSearch: { entity: Record<string, string> } }).globalSearch.entity;
    const missing = SEARCH_PROVIDERS.filter((p) => !entity[p.entityKey]).map((p) => p.entityKey);
    const stale = Object.keys(entity).filter((key) => !SEARCH_PROVIDERS.some((p) => p.entityKey === key));
    expect(stale).toEqual([]);
    expect(missing).toEqual([]);
  });
});
