import { badInput } from '@modules/platform/appBuild/releaseGuards';
import { configuredIdentifier, isPrivateApp, MOBILE_APPS } from '@modules/platform/appBuild/appRegistry';
import { currentSigning, readAscConfig } from '@modules/platform/appBuild/iosSigning.service';
import type { AppBuildApp, AppBuildPlatform } from '@modules/platform/appBuild/appBuild.model';
import { recordMobileAudit } from './mobileApp.audit';
import {
  MOBILE_SETUP_STATUSES,
  type IMobileAppState,
  type IMobileOrganization,
  type MobileSetupStatus,
} from './mobileApp.model';
import { mobileAppState, setupGaps } from './mobileApp.state';
import { readPublicVisibility } from './mobileApp.visibility';

/**
 * Organization access: who a private app may be installed by.
 *
 * The restriction itself is set by hand in the store's console — no API writes
 * or reads it — so this keeps the organization IDs, how far the person has got,
 * and their confirmation. It never turns a saved ID into a verified setup.
 */

/** Google's own ceiling for one private app. */
const MAX_ORGANIZATIONS = 1000;
const MAX_TEXT = 200;
const MAX_NOTE = 500;

/** `@duncit/regex` PLAY_ORGANIZATION_ID — a capital letter, then 5 to 19 letters or digits. */
const PLAY_ORGANIZATION_ID = /^[A-Z][A-Za-z0-9]{5,19}$/;
/** `@duncit/regex` APPLE_ORGANIZATION_ID — 4 to 20 letters or digits. */
const APPLE_ORGANIZATION_ID = /^[A-Za-z0-9]{4,20}$/;

export interface MobileDistributionInput {
  organizations: { organization_id: string; name?: string | null; description?: string | null }[];
  enrollment_status: MobileSetupStatus;
  distribution_status: MobileSetupStatus;
  management_status: MobileSetupStatus;
}

const trimmed = (value: unknown, max: number): string => String(value ?? '').trim().slice(0, max);

/** Identifiers people paste by mistake, per platform, with what each one really is. */
async function lookalikes(app: AppBuildApp, platform: AppBuildPlatform): Promise<Map<string, string>> {
  const found = new Map<string, string>();
  const add = (value: string | undefined, what: string) => {
    if (value) found.set(value.toLowerCase(), what);
  };
  add(await configuredIdentifier(app, platform), platform === 'ANDROID' ? 'the package name' : 'the bundle ID');
  if (platform === 'ANDROID') return found;
  const [config, signing] = await Promise.all([readAscConfig(app), currentSigning(app)]);
  add(config?.creds.keyId, 'the App Store Connect Key ID');
  add(config?.creds.issuerId, 'the App Store Connect Issuer ID');
  add(signing?.team_id, 'the Apple Developer Team ID');
  return found;
}

async function cleanOrganizations(
  app: AppBuildApp,
  platform: AppBuildPlatform,
  input: MobileDistributionInput['organizations']
): Promise<IMobileOrganization[]> {
  const organizations = input.map((o) => ({
    organization_id: trimmed(o.organization_id, MAX_TEXT),
    name: trimmed(o.name, MAX_TEXT),
    description: trimmed(o.description, MAX_TEXT),
  }));
  if (organizations.length > MAX_ORGANIZATIONS) throw badInput(`At most ${MAX_ORGANIZATIONS} organizations are allowed.`);
  const pattern = platform === 'ANDROID' ? PLAY_ORGANIZATION_ID : APPLE_ORGANIZATION_ID;
  const wrong = await lookalikes(app, platform);
  const seen = new Set<string>();
  for (const { organization_id: id } of organizations) {
    const what = wrong.get(id.toLowerCase());
    if (what) throw badInput(`${id} is ${what}, not an Organization ID.`);
    if (!pattern.test(id)) throw badInput(`“${id}” does not look like an Organization ID for this store.`);
    if (seen.has(id)) throw badInput(`${id} is listed twice.`);
    seen.add(id);
  }
  return organizations;
}

const idsOf = (organizations: readonly IMobileOrganization[]): string =>
  organizations
    .map((o) => o.organization_id)
    .sort((a, b) => a.localeCompare(b))
    .join(',');

function requirePrivate(app: AppBuildApp, platform: AppBuildPlatform): void {
  if (!isPrivateApp(app, platform)) {
    throw badInput(`${MOBILE_APPS[app].name} is a public application; it has no organizations.`);
  }
}

/**
 * Save the organizations and how far the setup has got. Different
 * organizations need a new confirmation: what was confirmed was the old list.
 */
export async function updateMobileDistribution(
  app: AppBuildApp,
  platform: AppBuildPlatform,
  input: MobileDistributionInput,
  by: string
): Promise<IMobileAppState> {
  requirePrivate(app, platform);
  const organizations = await cleanOrganizations(app, platform, input.organizations);
  for (const status of [input.enrollment_status, input.distribution_status, input.management_status]) {
    if (!MOBILE_SETUP_STATUSES.includes(status)) throw badInput('That is not a setup status.');
  }
  const state = await mobileAppState(app, platform);
  const changed = idsOf(state.organizations) !== idsOf(organizations);
  state.organizations = organizations;
  state.enrollment_status = input.enrollment_status;
  state.distribution_status = input.distribution_status;
  state.management_status = input.management_status;
  if (changed || setupGaps(state).length > 0) {
    state.confirmed_at = null;
    state.confirmed_by = '';
    state.confirmation_note = '';
  }
  state.updated_by = by;
  await state.save();
  await recordMobileAudit({
    app,
    platform,
    action: 'DISTRIBUTION_SAVED',
    summary: `${organizations.length} organization(s)${changed ? ': changed, confirmation needed' : ''}`,
    actor: by,
  });
  return state;
}

/** Read the store's public page and keep the answer. */
export async function checkMobileVisibility(app: AppBuildApp, platform: AppBuildPlatform, by: string): Promise<IMobileAppState> {
  const state = await mobileAppState(app, platform);
  const answer = await readPublicVisibility(platform, await configuredIdentifier(app, platform));
  state.public_check = { ...answer, checked_at: new Date() };
  await state.save();
  await recordMobileAudit({
    app,
    platform,
    action: 'VISIBILITY_CHECKED',
    summary: `${answer.visible}: ${answer.detail}`,
    actor: by,
  });
  return state;
}

/**
 * A person says they checked the store's console: the app reaches these
 * organizations only. Refused while anything is missing, and refused when the
 * store shows a public page — a person's word does not outrank that.
 */
export async function confirmMobileDistribution(
  app: AppBuildApp,
  platform: AppBuildPlatform,
  note: string,
  by: string
): Promise<IMobileAppState> {
  requirePrivate(app, platform);
  const state = await checkMobileVisibility(app, platform, by);
  if (state.public_check.visible === 'YES') {
    throw badInput(`This application is public: ${state.public_check.detail} It cannot be confirmed as private.`);
  }
  const gaps = setupGaps(state);
  if (gaps.length > 0) throw badInput(`Finish the setup first: ${gaps.join(', ')}.`);
  state.confirmed_at = new Date();
  state.confirmed_by = by;
  state.confirmation_note = trimmed(note, MAX_NOTE);
  await state.save();
  await recordMobileAudit({
    app,
    platform,
    action: 'DISTRIBUTION_CONFIRMED',
    summary: idsOf(state.organizations),
    actor: by,
  });
  return state;
}
