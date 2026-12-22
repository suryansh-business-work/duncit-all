/**
 * tech_mobile_release_readiness: the newest production build of each
 * application and platform, through the portal's own release check for every
 * place it could go — as the signed-in person, and never releasing anything.
 */
import { Kind, print, validate, type DocumentNode } from 'graphql';
import { resolvers, typeDefsByModule } from '@modules/index';
import { getCatalog, registerCatalogSource } from '../../catalog/catalog';
import { isListedOn } from '../../catalog/visibility';
import { ToolInputError } from '../../execute/validate';
import { GATEWAY_ENDPOINT } from '../../mcp.constants';
import { mobileReleaseReadinessTool } from '../../tools/tech/mobile-release.tool';
import { toolContext, type FakeContext } from './fixtures';

registerCatalogSource({ typeDefsByModule, resolvers });
const catalog = getCatalog();

const platform = (over: Record<string, unknown> = {}) => ({
  platform: 'ANDROID',
  identifier: 'com.duncit.mobile',
  distribution: 'PUBLIC',
  distribution_state: 'NOT_REQUIRED',
  store_configured: true,
  connection_ok: true,
  connection_message: '',
  open_issues: 0,
  release_targets: ['PLAY_INTERNAL', 'PLAY_PRODUCTION'],
  latest_production_build: { id: 'b1', build_no: 'DUN-BLD-000412', version: '1.87.0', build_number: '211630908', created_at: '2026-11-30T00:00:00.000Z' },
  ...over,
});
const APPS = [
  {
    app: 'DUNCIT', name: 'Duncit', audience: 'PUBLIC',
    android: platform(),
    ios: platform({ platform: 'IOS', release_targets: ['TESTFLIGHT', 'APP_REVIEW'], latest_production_build: null }),
  },
  {
    app: 'CRM', name: 'Duncit CRM', audience: 'ORGANIZATION',
    android: platform({
      identifier: 'com.duncit.crm', distribution: 'MANAGED_GOOGLE_PLAY_PRIVATE', distribution_state: 'NEEDS_CONFIRMATION', open_issues: 1,
      release_targets: ['PLAY_PRODUCTION'], latest_production_build: { id: 'c1', build_no: 'DUN-BLD-000400', version: '1.2.0', build_number: '40', created_at: '2026-11-29T00:00:00.000Z' },
    }),
    ios: platform({ platform: 'IOS', identifier: 'com.duncit.crm', release_targets: ['TESTFLIGHT'], latest_production_build: { id: 'c2', build_no: 'DUN-BLD-000401', version: '1.2.0', build_number: '41', created_at: '2026-11-29T00:00:00.000Z' } }),
  },
];
const preflight = (over: Record<string, unknown> = {}) => ({
  data: {
    releasePreflight: {
      production: false, organizations: [], release_notes: '', can_release: true,
      checks: [{ key: 'build', status: 'PASS', detail: '' }],
      ...over,
    },
  },
});

interface Report {
  ready: number;
  blocked: number;
  without_build: number;
  platforms: {
    app: string; platform: string; audience: string; identifier: string; distribution_state: string; open_issues: number; note: string;
    build: { build_no: string } | null;
    targets: { target: string; production?: boolean; can_release: boolean; blockers: string[]; warnings: string[]; organizations?: string[]; release_notes?: string }[];
  }[];
}

let context: FakeContext;
const run = async (args: Record<string, unknown> = {}) => (await mobileReleaseReadinessTool.run(context, args)) as Report;
const asked = () => context.execute.mock.calls.slice(1).map(([, variables]) => `${variables.build_id}:${variables.target}`).sort((a, b) => a.localeCompare(b));

beforeEach(() => {
  context = toolContext({ endpoint: 'tech' });
  context.execute.mockImplementation(async (document: DocumentNode, variables: Record<string, string>) => {
    if (print(document).includes('mobileApps')) return { data: { mobileApps: APPS } };
    if (variables.target === 'PLAY_PRODUCTION' && variables.build_id === 'c1') {
      return preflight({
        production: true, can_release: false, organizations: ['Duncit (LC0123abcd)'], release_notes: 'Fixes',
        checks: [
          { key: 'distribution', status: 'BLOCK', detail: 'Confirm the private distribution first.' },
          { key: 'android_16kb', status: 'BLOCK', detail: 'Not aligned to 16 KB: libjsiudp.so.', fix: 'Link with max-page-size=16384.' },
          { key: 'testing', status: 'WARN', detail: 'No internal test of this build.' },
          { key: 'build', status: 'PASS', detail: '' },
        ],
      });
    }
    return preflight();
  });
});

describe('the tool', () => {
  it('is read-only, needs no confirmation and is listed on the gateway and the tech connector only', () => {
    expect(mobileReleaseReadinessTool).toMatchObject({ risk: 'READ', confirm: false, outward: false, category: 'tech', listedOn: [GATEWAY_ENDPOINT, 'tech'] });
    expect(isListedOn(mobileReleaseReadinessTool, 'tech')).toBe(true);
    expect(isListedOn(mobileReleaseReadinessTool, 'crm')).toBe(false);
  });

  it('asks the API only for what its schema has, and only reads', async () => {
    await run();
    const documents = context.execute.mock.calls.map(([document]) => document as DocumentNode);
    for (const document of documents.slice(0, 2)) {
      expect(validate(catalog.schema, document)).toEqual([]);
      const operations = document.definitions.filter((definition) => definition.kind === Kind.OPERATION_DEFINITION);
      expect(operations.map((operation) => operation.operation)).toEqual(['query']);
    }
  });

  it.each([[{ app: 'OTHER' }], [{ platform: 'WEB' }], [{ release: true }]])('refuses %o', async (args) => {
    await expect(run(args)).rejects.toBeInstanceOf(ToolInputError);
    expect(context.execute).not.toHaveBeenCalled();
  });
});

describe('what it reports', () => {
  it('puts each application’s own newest production build through every place it could go', async () => {
    const report = await run();
    expect(asked()).toEqual(['b1:PLAY_INTERNAL', 'b1:PLAY_PRODUCTION', 'c1:PLAY_PRODUCTION', 'c2:TESTFLIGHT']);
    expect(report).toMatchObject({ ready: 3, blocked: 1, without_build: 1 });
    expect(report.platforms.map((p) => `${p.app} ${p.platform}`)).toEqual(['DUNCIT ANDROID', 'DUNCIT IOS', 'CRM ANDROID', 'CRM IOS']);
  });

  it('gives a blocked release its blockers, warnings, organizations and notes, and leaves out what passed', async () => {
    const [crm] = (await run({ app: 'CRM', platform: 'ANDROID' })).platforms;
    expect(crm).toMatchObject({
      audience: 'ORGANIZATION', identifier: 'com.duncit.crm', distribution_state: 'NEEDS_CONFIRMATION', open_issues: 1, build: { build_no: 'DUN-BLD-000400' }, note: '',
    });
    expect(crm.targets).toEqual([
      {
        target: 'PLAY_PRODUCTION', production: true, can_release: false,
        blockers: ['distribution: Confirm the private distribution first.', 'android_16kb: Not aligned to 16 KB: libjsiudp.so. Fix: Link with max-page-size=16384.'], warnings: ['testing: No internal test of this build.'],
        organizations: ['Duncit (LC0123abcd)'], release_notes: 'Fixes',
      },
    ]);
  });

  it('says so when there is no build, and checks nothing for it', async () => {
    const report = await run({ app: 'DUNCIT', platform: 'IOS' });
    expect(report).toMatchObject({ ready: 0, blocked: 0, without_build: 1 });
    expect(report.platforms).toHaveLength(1);
    expect(report.platforms[0]).toMatchObject({ build: null, targets: [], note: 'There is no successful production build to release yet.' });
    expect(context.execute).toHaveBeenCalledTimes(1);
  });

  it('keeps to one application or one platform', async () => {
    expect((await run({ app: 'DUNCIT' })).platforms.map((p) => p.app)).toEqual(['DUNCIT', 'DUNCIT']);
    expect((await run({ platform: 'IOS' })).platforms.map((p) => p.app)).toEqual(['DUNCIT', 'CRM']);
  });

  it('takes Venue Studio as an application of its own, and shows none of the others for it', async () => {
    const report = await run({ app: 'VENUE' });
    expect(report).toMatchObject({ ready: 0, blocked: 0, without_build: 0 });
    expect(report.platforms).toEqual([]);
  });
});

describe('when the API refuses', () => {
  it('passes on that the person may not read the applications', async () => {
    context.execute.mockResolvedValue({ data: null, errors: [{ message: 'Access Denied', extensions: { code: 'FORBIDDEN' } }] });
    await expect(run()).rejects.toMatchObject({ message: 'Access Denied', extensions: { code: 'FORBIDDEN' } });
  });

  it('reports a check that could not be read as that place’s blocker, and still answers for the rest', async () => {
    context.execute.mockImplementation(async (document: DocumentNode, variables: Record<string, string>) => {
      if (print(document).includes('mobileApps')) return { data: { mobileApps: APPS } };
      if (variables.target === 'PLAY_INTERNAL') return { data: null, errors: [{ message: 'That build no longer exists', extensions: {} }] };
      if (variables.target === 'TESTFLIGHT') throw 'the request was cut off';
      return preflight();
    });
    const report = await run();
    const byTarget = new Map(report.platforms.flatMap((p) => p.targets.map((t) => [`${p.app}:${t.target}`, t] as const)));
    expect(byTarget.get('DUNCIT:PLAY_INTERNAL')).toEqual({ target: 'PLAY_INTERNAL', can_release: false, blockers: ['That build no longer exists'], warnings: [] });
    expect(byTarget.get('CRM:TESTFLIGHT')).toMatchObject({ can_release: false, blockers: ['the request was cut off'] });
    expect(byTarget.get('DUNCIT:PLAY_PRODUCTION')).toMatchObject({ can_release: true });
    expect(report).toMatchObject({ ready: 2, blocked: 2 });
  });
});
