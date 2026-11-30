/**
 * Mobile Applications on MCP: every operation the Tech portal's screens send is
 * a tool on the tech connector or is kept out with a reason, the ones that reach
 * a store wait for a person, and no tool hands out a key.
 */
import fs from 'node:fs';
import path from 'node:path';
import { Kind, parse, type ObjectTypeDefinitionNode, type ObjectTypeExtensionNode } from 'graphql';
import { resolvers, typeDefsByModule } from '@modules/index';
import { getCatalog, registerCatalogSource } from '../../catalog/catalog';
import { deniedReason } from '../../catalog/denylist';
import { isListedOn } from '../../catalog/visibility';
import { GATEWAY_ENDPOINT } from '../../mcp.constants';
import { instructionsFor, MOBILE_APPS_RULE } from '../../server/mcp.server';
import type { GraphQLTool } from '../../tools/tool.types';

registerCatalogSource({ typeDefsByModule, resolvers });
const catalog = getCatalog();
const tools = new Map(
  catalog.tools.filter((tool): tool is GraphQLTool => tool.source === 'graphql').map((tool) => [`${tool.kind}:${tool.field}`, tool])
);

const REPO_ROOT = path.resolve(__dirname, '../../../../../..');
const SCREENS = ['portals/tech/src/pages/mobile-apps', 'portals/tech/src/pages/app-builds'];

const sourceFiles = (dir: string): string[] =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? sourceFiles(full) : [full];
  });

/** The root fields every gql document in the screens asks for, as KIND:field. */
const sentByTheScreens = [
  ...new Set(
    SCREENS.flatMap((dir) => sourceFiles(path.join(REPO_ROOT, dir)))
      .flatMap((file) => [...fs.readFileSync(file, 'utf8').matchAll(/gql`([^`]*)`/g)].map((match) => match[1].replaceAll(/\$\{[^}]*\}/g, '').replaceAll(/\{\s*\}/g, '')))
      .filter((source) => /^\s*(query|mutation)/.test(source))
      .flatMap((source) =>
        // Only the root field's name matters; a selection emptied of its interpolation still parses without it.
        [...source.matchAll(/^\s*(query|mutation)[^{]*\{\s*(\w+)/g)].map(([, kind, field]) => `${kind.toUpperCase()}:${field}`)
      )
  ),
];

/** The root fields a module declares. */
const declaredBy = (module: keyof typeof typeDefsByModule) =>
  parse(typeof typeDefsByModule[module] === 'string' ? String(typeDefsByModule[module]) : (typeDefsByModule[module] as { loc: { source: { body: string } } }).loc.source.body)
    .definitions.filter((d): d is ObjectTypeExtensionNode | ObjectTypeDefinitionNode => d.kind === Kind.OBJECT_TYPE_EXTENSION || d.kind === Kind.OBJECT_TYPE_DEFINITION)
    .filter((d) => d.name.value === 'Query' || d.name.value === 'Mutation')
    .flatMap((d) => (d.fields ?? []).map((f) => `${d.name.value.toUpperCase()}:${f.name.value}`));

describe('parity with the screens', () => {
  it('finds the operations the screens send', () => {
    expect(sentByTheScreens).toEqual(
      expect.arrayContaining(['QUERY:mobileApps', 'QUERY:releasePreflight', 'QUERY:storeReleases', 'MUTATION:pushAppBuildToPlayStore', 'MUTATION:confirmMobileDistribution'])
    );
  });

  it('has every one of them on the tech connector, or kept out for a stated reason', () => {
    const unreachable = sentByTheScreens.filter((operation) => {
      const tool = tools.get(operation);
      if (tool) return !isListedOn(tool, 'tech');
      return !deniedReason(operation.split(':')[1]);
    });
    expect(unreachable).toEqual([]);
  });

  it('has every operation the module declares, by its own name', () => {
    const names = declaredBy('mobileAppTypeDefs').map((operation) => tools.get(operation)?.name);
    expect(names).toHaveLength(18);
    expect(names).not.toContain(undefined);
    expect(names).toEqual(expect.arrayContaining(['tech_mobile_apps', 'tech_release_preflight', 'tech_confirm_mobile_distribution', 'tech_test_flight']));
  });
});

describe('what may not run without a person', () => {
  it.each([
    'pushAppBuildToPlayStore',
    'pushAppBuildToAppStore',
    'submitLatestBuildToStore',
    'changePlayRollout',
    'addTestFlightBuildToGroup',
    'updateMobileDistribution',
    'confirmMobileDistribution',
    'disableTestFlightPublicLink',
    'applyMobileOwnership',
    'deleteAppBuild',
  ])('%s waits for mcp_confirm', (field) => {
    expect(tools.get(`MUTATION:${field}`)?.confirm).toBe(true);
  });

  it('reads need no confirmation', () => {
    for (const field of ['mobileApps', 'releasePreflight', 'mobileReleaseHistory', 'testFlight', 'mobileAppAuditTable']) {
      expect(tools.get(`QUERY:${field}`)).toMatchObject({ confirm: false, risk: 'READ' });
    }
  });
});

describe('the shape each tool is held to', () => {
  const properties = (operation: string) => Object.keys((tools.get(operation)?.inputSchema as { properties: Record<string, unknown> }).properties);

  it('names the application wherever there are two', () => {
    for (const operation of [
      'QUERY:storeReleases', 'QUERY:storeListing', 'QUERY:storeReleaseSettings', 'QUERY:appBuildsTable', 'QUERY:mobileReleaseHistory',
      'MUTATION:updateStoreListing', 'MUTATION:submitLatestBuildToStore', 'MUTATION:generateIosSigning', 'MUTATION:testMobileConnection',
    ]) {
      expect(properties(operation)).toContain('app');
    }
  });

  it('takes the confirmation a production release needs', () => {
    expect(properties('MUTATION:pushAppBuildToPlayStore')).toEqual(expect.arrayContaining(['id', 'track', 'rollout_pct', 'confirm']));
    expect(properties('MUTATION:pushAppBuildToAppStore')).toEqual(expect.arrayContaining(['id', 'track', 'confirm']));
  });
});

describe('secrets', () => {
  it.each(['iosSigningBundle', 'crmIosSigningBundle', 'downloadIosSigningFile', 'issueAppBuildCiToken'])('%s is never a tool', (field) => {
    expect(deniedReason(field)).not.toBeNull();
    expect(tools.has(`QUERY:${field}`) || tools.has(`MUTATION:${field}`)).toBe(false);
  });
});

describe('what agents are told', () => {
  it('on the gateway and the tech connector only', () => {
    expect(instructionsFor(GATEWAY_ENDPOINT)).toContain(MOBILE_APPS_RULE);
    expect(instructionsFor('tech')).toContain(MOBILE_APPS_RULE);
    expect(instructionsFor('marketing')).not.toContain(MOBILE_APPS_RULE);
  });

  it('is to read first, ask, and never confirm a store setting for a person', () => {
    for (const phrase of [
      'tech_release_preflight', 'tech_latest_release_preflight', 'release only after they say yes', 'must never be released publicly',
      'idempotency_key', 'never confirm it for them', 'never that it is private', 'Never ask for or repeat a key',
    ]) {
      expect(MOBILE_APPS_RULE).toContain(phrase);
    }
  });

  it('names only tools that exist', () => {
    const named = [...MOBILE_APPS_RULE.matchAll(/\btech_[a-z_]+/g)].map(([name]) => name);
    const known = new Set(catalog.tools.map((tool) => tool.name));
    expect(named.filter((name) => !known.has(name))).toEqual([]);
  });
});
