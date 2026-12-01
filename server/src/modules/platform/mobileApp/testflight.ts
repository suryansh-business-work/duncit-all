import { logs } from '@observability/log';
import { asc, ascToken, findApp } from '@modules/platform/appBuild/appStoreConnect.gateway';
import { requireAscConfig, readAscConfig } from '@modules/platform/appBuild/iosSigning.service';
import { MOBILE_APPS } from '@modules/platform/appBuild/appRegistry';
import { badInput } from '@modules/platform/appBuild/releaseGuards';
import type { AppBuildApp } from '@modules/platform/appBuild/appBuild.model';
import { recordMobileAudit } from './mobileApp.audit';

/**
 * TestFlight, live from App Store Connect: the builds Apple holds for one app,
 * and the tester groups they can be given to. Nothing is stored — what the tab
 * shows is what Apple says now.
 */

const BUILD_LIMIT = '30';
const GROUP_LIMIT = '50';

export interface TestFlightBuild {
  id: string;
  version: string;
  build_number: string;
  /** Apple's processing: PROCESSING, FAILED, INVALID or VALID. */
  processing_state: string;
  /** Where the build stands for internal and for external testers, in Apple's words. */
  internal_state: string;
  external_state: string;
  expired: boolean;
  uploaded_at: string | null;
  expires_at: string | null;
}

export interface TestFlightGroup {
  id: string;
  name: string;
  internal: boolean;
  public_link_enabled: boolean;
  /** Whether this app may give builds to the group at all. */
  allowed: boolean;
}

export interface TestFlightPage {
  app: AppBuildApp;
  configured: boolean;
  builds: TestFlightBuild[];
  groups: TestFlightGroup[];
  error: string;
  fetched_at: string;
}

const text = (value: unknown): string => (typeof value === 'string' ? value : '');
const dateOf = (value: unknown): string | null => (typeof value === 'string' && value ? value : null);

/** One App Store Connect record, as far as this file reads one. */
interface AscRecord {
  id: string;
  type?: string;
  attributes?: Record<string, unknown>;
  relationships?: Record<string, { data?: { id?: string } | null } | undefined>;
}

const list = (value: unknown): AscRecord[] => (Array.isArray(value) ? value : []);

async function connect(app: AppBuildApp): Promise<{ token: string; appId: string }> {
  const { creds, bundleId } = await requireAscConfig(app);
  const token = ascToken(creds);
  const record = await findApp(token, bundleId);
  if (!record) throw badInput(`No App Store Connect app uses ${bundleId} yet — create it under Apps → New App first.`);
  return { token, appId: record.id };
}

async function readBuilds(token: string, appId: string): Promise<TestFlightBuild[]> {
  const query = new URLSearchParams({
    'filter[app]': appId,
    sort: '-uploadedDate',
    include: 'preReleaseVersion,buildBetaDetail',
    limit: BUILD_LIMIT,
  });
  const res = await asc.get(token, `/builds?${query}`);
  const included = new Map(list(res.included).map((i) => [`${i.type}:${i.id}`, i.attributes ?? {}]));
  return list(res.data).map((build) => {
    const a = build.attributes ?? {};
    const related = (name: string, type: string) =>
      included.get(`${type}:${build.relationships?.[name]?.data?.id ?? ''}`) ?? {};
    const beta = related('buildBetaDetail', 'buildBetaDetails');
    return {
      id: String(build.id),
      version: text(related('preReleaseVersion', 'preReleaseVersions').version),
      build_number: text(a.version),
      processing_state: text(a.processingState),
      internal_state: text(beta.internalBuildState),
      external_state: text(beta.externalBuildState),
      expired: a.expired === true,
      uploaded_at: dateOf(a.uploadedDate),
      expires_at: dateOf(a.expirationDate),
    };
  });
}

async function readGroups(token: string, appId: string, app: AppBuildApp): Promise<TestFlightGroup[]> {
  const res = await asc.get(token, `/apps/${appId}/betaGroups?${new URLSearchParams({ limit: GROUP_LIMIT })}`);
  return list(res.data).map((group) => {
    const a = group.attributes ?? {};
    const internal = a.isInternalGroup === true;
    return {
      id: String(group.id),
      name: text(a.name),
      internal,
      public_link_enabled: a.publicLinkEnabled === true,
      allowed: internal || MOBILE_APPS[app].externalTesting,
    };
  });
}

/** The TestFlight tab. An app that is not connected, or that Apple refused, still answers with why. */
export async function testFlight(app: AppBuildApp): Promise<TestFlightPage> {
  const base = { app, builds: [], groups: [], error: '', fetched_at: new Date().toISOString() };
  if (!(await readAscConfig(app))) return { ...base, configured: false };
  try {
    const { token, appId } = await connect(app);
    const [builds, groups] = await Promise.all([readBuilds(token, appId), readGroups(token, appId, app)]);
    return { ...base, configured: true, builds, groups };
  } catch (err) {
    logs.server.error('mobileApp', 'testFlight', { error: err, app });
    return { ...base, configured: true, error: err instanceof Error ? err.message : String(err) };
  }
}

/** The group of this app with this id — an id of another app's group is simply not found. */
async function requireGroup(token: string, appId: string, app: AppBuildApp, groupId: string): Promise<TestFlightGroup> {
  const group = (await readGroups(token, appId, app)).find((g) => g.id === groupId);
  if (!group) throw badInput('That tester group is not one of this application’s.');
  return group;
}

/** Give one processed build to one tester group. A private app only ever to people in the organization. */
export async function addTestFlightBuildToGroup(app: AppBuildApp, buildId: string, groupId: string, by: string): Promise<TestFlightPage> {
  const { token, appId } = await connect(app);
  const group = await requireGroup(token, appId, app, groupId);
  if (!group.allowed) {
    throw badInput(`${MOBILE_APPS[app].name} is for the organization only; “${group.name}” is an external group.`);
  }
  const build = (await readBuilds(token, appId)).find((b) => b.id === buildId);
  if (!build) throw badInput('That build is not one of this application’s.');
  if (build.processing_state !== 'VALID' || build.expired) throw badInput('Only a processed build that has not expired can be given to testers.');
  await asc.post(token, `/betaGroups/${group.id}/relationships/builds`, [{ type: 'builds', id: build.id }]);
  await recordMobileAudit({
    app,
    platform: 'IOS',
    action: 'TESTING_CHANGED',
    summary: `${build.version} (${build.build_number}) → ${group.name}`,
    actor: by,
  });
  return testFlight(app);
}

/** Turn a group's public invitation link off. There is no way to turn one on from here. */
export async function disableTestFlightPublicLink(app: AppBuildApp, groupId: string, by: string): Promise<TestFlightPage> {
  const { token, appId } = await connect(app);
  const group = await requireGroup(token, appId, app, groupId);
  await asc.patch(token, `/betaGroups/${group.id}`, {
    type: 'betaGroups',
    id: group.id,
    attributes: { publicLinkEnabled: false },
  });
  await recordMobileAudit({
    app,
    platform: 'IOS',
    action: 'TESTING_CHANGED',
    summary: `Public link off: ${group.name}`,
    actor: by,
  });
  return testFlight(app);
}
