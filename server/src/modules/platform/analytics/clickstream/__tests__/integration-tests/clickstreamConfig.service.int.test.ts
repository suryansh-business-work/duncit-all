import { Types } from 'mongoose';
import { CLICKSTREAM_PERMISSIONS, type ClickstreamPermission } from '../../clickstream.permissions';
import { clickstreamActorOf, type ClickstreamActor } from '../../access/clickstreamAccess';
import { ClickstreamAuditModel } from '../../audit/clickstreamAudit.model';
import { DEFAULT_LIMITS, DEFAULT_PRIVACY } from '../../config/clickstreamConfig.defaults';
import { clientSliceOf, effectiveFromState } from '../../config/clickstreamConfig.effective';
import { isServerFeatureOn } from '../../config/clickstreamConfig.flags';
import { clickstreamConfigHistory } from '../../config/clickstreamConfig.history';
import { ClickstreamConfigVersionModel, ClickstreamRuleModel } from '../../config/clickstreamConfig.model';
import { presentConfig } from '../../config/clickstreamConfig.present';
import { clickstreamConfigService } from '../../config/clickstreamConfig.service';
import { forgetConfigState, getConfigState } from '../../config/clickstreamConfig.store';

/**
 * Every configuration change: versioned with a snapshot and an audit row,
 * refused on a stale version, and gated by the finer permissions (pixel
 * capture, sensitive screens) that an AI never holds.
 */

const HOUR = 3_600_000;
const ANDROID = { platform: 'android' as const, app_version: '1.0.0', user_id: null, segments: ['anonymous'] };

const actor = (permissions: readonly ClickstreamPermission[], over: Partial<ClickstreamActor> = {}): ClickstreamActor => ({
  id: new Types.ObjectId().toHexString(),
  roles: ['TECH_MANAGER'],
  kind: 'HUMAN',
  permissions: new Set(permissions),
  ...over,
});

const operator = () => actor(['clickstream.config.manage', 'clickstream.storage.manage', 'clickstream.retention.manage']);
const superAdmin = () => actor(CLICKSTREAM_PERMISSIONS, { roles: ['SUPER_ADMIN'] });
const aiSuperAdmin = () => clickstreamActorOf({ id: new Types.ObjectId().toHexString(), roles: ['SUPER_ADMIN'] }, 'AI');

const codeOf = async (work: Promise<unknown>) => {
  try {
    await work;
    return 'OK';
  } catch (error) {
    return String((error as { extensions?: { code?: unknown } }).extensions?.code ?? error);
  }
};

beforeEach(() => forgetConfigState());

describe('updateSettings', () => {
  it('saves a change as a new version with its snapshot and an audit row', async () => {
    const who = operator();
    const before = await getConfigState();
    expect(before.version).toBe(1);

    const state = await clickstreamConfigService.updateSettings({ limits: { batch_size: 30 }, reason: 'Smaller batches on slow networks' }, who);

    expect(state.version).toBe(2);
    expect(state.limits).toEqual({ ...DEFAULT_LIMITS, batch_size: 30 });
    const snapshot = await ClickstreamConfigVersionModel.findOne({ version: 2 }).lean();
    expect(snapshot).toMatchObject({ environment: 'staging', action: 'UPDATE_SETTINGS', reason: 'Smaller batches on slow networks', changed_by_id: who.id });
    expect((snapshot?.snapshot as { limits: { batch_size: number } }).limits.batch_size).toBe(30);
    const audit = await ClickstreamAuditModel.findOne({ action: 'updateClickstreamConfig' }).lean();
    expect(audit).toMatchObject({ category: 'CONFIG', outcome: 'OK', actor_id: who.id, actor_kind: 'HUMAN', scope: { version: 2 } });
    expect(audit?.before).toMatchObject({ limits: { batch_size: DEFAULT_LIMITS.batch_size } });
  });

  it('refuses a save made on an older version, and changes nothing', async () => {
    const who = operator();
    await clickstreamConfigService.updateSettings({ limits: { batch_size: 30 }, expected_version: 1, reason: 'First change' }, who);
    expect(await codeOf(clickstreamConfigService.updateSettings({ limits: { batch_size: 40 }, expected_version: 1, reason: 'Stale change' }, who))).toBe('CONFLICT');
    forgetConfigState();
    const state = await getConfigState();
    expect(state).toMatchObject({ version: 2, limits: { batch_size: 30 } });
    expect(await ClickstreamConfigVersionModel.countDocuments()).toBe(1);
  });

  it('refuses an invalid patch before touching anything', async () => {
    expect(await codeOf(clickstreamConfigService.updateSettings({ limits: { batch_size: 500 }, reason: 'Too big' }, operator()))).toBe('BAD_USER_INPUT');
    expect(await ClickstreamConfigVersionModel.countDocuments()).toBe(0);
  });

  it('needs the storage permission for quotas and the retention permission for retention', async () => {
    const configOnly = actor(['clickstream.config.manage']);
    expect(await codeOf(clickstreamConfigService.updateSettings({ quotas: { max_daily_events: 5_000 }, reason: 'Quota' }, configOnly))).toBe('FORBIDDEN');
    expect(await codeOf(clickstreamConfigService.updateSettings({ retention: { raw_clickstream: 10 }, reason: 'Retention' }, configOnly))).toBe('FORBIDDEN');
    expect(await ClickstreamAuditModel.countDocuments({ category: 'SECURITY', outcome: 'DENIED', actor_id: configOnly.id })).toBe(2);
    const state = await clickstreamConfigService.updateSettings({ retention: { raw_clickstream: 10 }, reason: 'Retention' }, operator());
    expect(state.retention.raw_clickstream).toBe(10);
  });
});

describe('pixel capture and sensitive screens', () => {
  it('switches screen recording on only for a person holding the Recording permission', async () => {
    const plain = operator();
    expect(await codeOf(clickstreamConfigService.updateSettings({ features: { screen_recording: true }, reason: 'Record' }, plain))).toBe('FORBIDDEN');
    expect(await ClickstreamAuditModel.findOne({ category: 'SECURITY', actor_id: plain.id }).lean()).toMatchObject({
      outcome: 'DENIED',
      message: 'Missing permission clickstream.recording_config.manage',
    });

    const ai = await aiSuperAdmin();
    expect(await codeOf(clickstreamConfigService.toggleFeature({ key: 'screen_recording', enabled: true, reason: 'Record' }, ai))).toBe('FORBIDDEN');

    const state = await clickstreamConfigService.updateSettings({ features: { screen_recording: true }, reason: 'Record' }, superAdmin());
    expect(state.features.screen_recording).toBe(true);
  });

  it('lets anyone turn pixel capture off', async () => {
    const state = await clickstreamConfigService.toggleFeature({ key: 'ui_snapshots', enabled: false, reason: 'Stop snapshots' }, operator());
    expect(state.features.ui_snapshots).toBe(false);
  });

  it('lets only a Super Admin person lift a shipped sensitive exclusion', async () => {
    const without = DEFAULT_PRIVACY.excluded_screens.filter((screen) => screen !== 'Login');
    const patch = { privacy: { excluded_screens: without }, reason: 'Track the login screen' };
    const plain = operator();
    expect(await codeOf(clickstreamConfigService.updateSettings(patch, plain))).toBe('FORBIDDEN');
    expect(await ClickstreamAuditModel.findOne({ category: 'SECURITY', actor_id: plain.id }).lean()).toMatchObject({ message: 'Lifting sensitive exclusions: Login' });
    expect(await codeOf(clickstreamConfigService.updateSettings(patch, await aiSuperAdmin()))).toBe('FORBIDDEN');
    forgetConfigState();
    expect((await getConfigState()).privacy.excluded_screens).toContain('Login');

    const state = await clickstreamConfigService.updateSettings(patch, superAdmin());
    expect(state.privacy.excluded_screens).not.toContain('Login');
  });

  it('lets anyone who manages config add an exclusion', async () => {
    const state = await clickstreamConfigService.manageExclusions({ add_screens: [' Referrals '], reason: 'Hide referrals' }, operator());
    expect(state.privacy.excluded_screens).toEqual([...DEFAULT_PRIVACY.excluded_screens, 'Referrals']);
  });
});

describe('toggleFeature', () => {
  it('turns a switch on or off at the global level', async () => {
    const state = await clickstreamConfigService.toggleFeature({ key: 'scroll', enabled: false, reason: 'Too noisy' }, operator());
    expect(state.features.scroll).toBe(false);
    expect(await ClickstreamRuleModel.countDocuments()).toBe(0);
  });

  it('makes a temporary activation a GLOBAL rule that ends on its own, leaving the saved switch as it was', async () => {
    const until = new Date(Date.now() + HOUR);
    const state = await clickstreamConfigService.toggleFeature({ key: 'gesture', enabled: true, expires_at: until.toISOString(), reason: 'One hour of gestures' }, operator());

    expect(state.features.gesture).toBeUndefined();
    expect(state.rules).toHaveLength(1);
    expect(state.rules[0]).toMatchObject({ scope: 'GLOBAL', match: '*', features: { gesture: true }, expires_at: until });
    expect(effectiveFromState(state, ANDROID).features.gesture).toBe(true);
    expect(effectiveFromState(state, ANDROID, new Date(until.getTime() + 1)).features.gesture).toBe(false);
    expect(await ClickstreamAuditModel.findOne({ action: 'toggleClickstreamFeature' }).lean()).toMatchObject({ after: { gesture: true, expires_at: until.toISOString() } });
  });

  it('shows a temporary activation in the console exactly as the server-side gate reads it, and back once it ends', async () => {
    const until = new Date(Date.now() + HOUR);
    const state = await clickstreamConfigService.toggleFeature({ key: 'mcp_access', enabled: true, expires_at: until.toISOString(), reason: 'One hour of AI analytics' }, operator());
    const switchOf = async (at: Date) => (await presentConfig(state, at)).switches.find((one) => one.key === 'mcp_access');

    expect(await isServerFeatureOn('mcp_access')).toBe(true);
    expect(await switchOf(new Date())).toMatchObject({ enabled: true, source: 'GLOBAL:*' });

    const after = new Date(until.getTime() + 1);
    expect(await isServerFeatureOn('mcp_access', after)).toBe(false);
    expect(await switchOf(after)).toMatchObject({ enabled: false, source: 'default' });
  });

  it('shows a saved switch as off while a live temporary rule holds it off, as the gate reads it', async () => {
    await clickstreamConfigService.toggleFeature({ key: 'mcp_access', enabled: true, reason: 'AI analytics on' }, operator());
    const state = await clickstreamConfigService.toggleFeature({ key: 'mcp_access', enabled: false, expires_at: new Date(Date.now() + HOUR).toISOString(), reason: 'Pause AI for an hour' }, operator());

    expect(state.features.mcp_access).toBe(true);
    expect(await isServerFeatureOn('mcp_access')).toBe(false);
    expect((await presentConfig(state)).switches.find((one) => one.key === 'mcp_access')).toMatchObject({ enabled: false, source: 'GLOBAL:*' });
  });

  it('refuses an end in the past', async () => {
    expect(await codeOf(clickstreamConfigService.toggleFeature({ key: 'gesture', enabled: true, expires_at: new Date(Date.now() - 1_000).toISOString(), reason: 'Too late' }, operator()))).toBe('BAD_USER_INPUT');
  });
});

describe('emergency kill switch', () => {
  it('turns every app off at once, and back on when cleared', async () => {
    const who = operator();
    const killed = await clickstreamConfigService.emergencyDisable({ reason: 'Suspected leak' }, who);
    expect(killed).toMatchObject({ killed: true, kill_reason: 'Suspected leak', kill_by_id: who.id });
    const slice = clientSliceOf(effectiveFromState(killed, ANDROID));
    expect(slice.enabled).toBe(false);
    expect(slice.features).toEqual([]);

    const cleared = await clickstreamConfigService.clearEmergency({ reason: 'All clear' }, who);
    expect(cleared.killed).toBe(false);
    expect(clientSliceOf(effectiveFromState(cleared, ANDROID)).enabled).toBe(true);
    expect(await ClickstreamAuditModel.countDocuments({ action: { $in: ['emergencyDisableClickstream', 'clearClickstreamEmergency'] } })).toBe(2);
  });
});

describe('rollback', () => {
  it('puts a past version back as the newest one, keeping the history', async () => {
    const who = operator();
    await clickstreamConfigService.updateSettings({ limits: { batch_size: 30 }, reason: 'Thirty' }, who);
    await clickstreamConfigService.updateSettings({ limits: { batch_size: 40 }, reason: 'Forty' }, who);

    const state = await clickstreamConfigHistory.rollback(2, { reason: 'Forty was worse' }, who);

    expect(state.version).toBe(4);
    expect(state.limits.batch_size).toBe(30);
    expect(await ClickstreamConfigVersionModel.findOne({ version: 4 }).lean()).toMatchObject({ action: 'ROLLBACK', summary: 'Rolled back to version 2' });
    expect(await ClickstreamConfigVersionModel.countDocuments()).toBe(3);
  });

  it('refuses a version that does not exist', async () => {
    expect(await codeOf(clickstreamConfigHistory.rollback(99, { reason: 'Nowhere' }, operator()))).toBe('NOT_FOUND');
  });
});

describe('export and import', () => {
  it('round-trips the configuration, never carrying a rule that names a person', async () => {
    const who = operator();
    const person = new Types.ObjectId().toHexString();
    await clickstreamConfigService.saveRule({ scope: 'USER', match: person, features: { scroll: true }, reason: 'Support case 41' }, who);
    await clickstreamConfigService.saveRule({ scope: 'SCREEN', match: 'Explore', features: { scroll: false }, reason: 'Noisy list' }, who);
    await clickstreamConfigService.toggleFeature({ key: 'gesture', enabled: true, reason: 'Gestures on' }, who);

    const json = await clickstreamConfigHistory.exportJson(who);
    const file = JSON.parse(json) as { format: string; features: Record<string, boolean>; rules: { scope: string; match: string }[] };
    expect(file.format).toBe('duncit.clickstream.config');
    expect(file.features.gesture).toBe(true);
    expect(file.rules).toEqual([expect.objectContaining({ scope: 'SCREEN', match: 'Explore' })]);
    expect(json).not.toContain(person);
    expect(await ClickstreamAuditModel.countDocuments({ category: 'EXPORT', action: 'exportClickstreamConfig' })).toBe(1);

    await clickstreamConfigService.toggleFeature({ key: 'gesture', enabled: false, reason: 'Gestures off' }, who);
    const imported = await clickstreamConfigHistory.importJson({ config_json: json, reason: 'Restore the export' }, who);

    expect(imported.features.gesture).toBe(true);
    expect(imported.rules.map((rule) => `${rule.scope}:${rule.match}`)).toEqual(['SCREEN:Explore']);
    expect(await ClickstreamConfigVersionModel.findOne({ version: imported.version }).lean()).toMatchObject({ action: 'IMPORT' });
  });

  it('refuses a file that is not JSON or not an export', async () => {
    const who = operator();
    expect(await codeOf(clickstreamConfigHistory.importJson({ config_json: '{nope', reason: 'Broken file' }, who))).toBe('BAD_USER_INPUT');
    expect(await codeOf(clickstreamConfigHistory.importJson({ config_json: JSON.stringify({ format: 'other' }), reason: 'Wrong file' }, who))).toBe('BAD_USER_INPUT');
  });

  it('keeps every shipped excluded screen when an imported file leaves the privacy lists out', async () => {
    const techManager = operator();
    const file = JSON.parse(await clickstreamConfigHistory.exportJson(techManager)) as Record<string, unknown>;
    const state = await clickstreamConfigHistory.importJson({ config_json: JSON.stringify({ ...file, privacy: {} }), reason: 'File without privacy' }, techManager);
    expect(state.privacy.excluded_screens).toEqual(DEFAULT_PRIVACY.excluded_screens);
    forgetConfigState();
    expect((await getConfigState()).privacy).toEqual(DEFAULT_PRIVACY);
  });

  it('refuses an imported list missing a shipped screen unless a Super Admin person imports it', async () => {
    const techManager = operator();
    const file = JSON.parse(await clickstreamConfigHistory.exportJson(techManager)) as Record<string, unknown>;
    const json = JSON.stringify({ ...file, privacy: { excluded_screens: DEFAULT_PRIVACY.excluded_screens.filter((screen) => screen !== 'Checkout') } });

    expect(await codeOf(clickstreamConfigHistory.importJson({ config_json: json, reason: 'Track checkout' }, techManager))).toBe('FORBIDDEN');
    expect(await codeOf(clickstreamConfigHistory.importJson({ config_json: json, reason: 'Track checkout' }, await aiSuperAdmin()))).toBe('FORBIDDEN');
    forgetConfigState();
    expect((await getConfigState()).privacy.excluded_screens).toContain('Checkout');

    const state = await clickstreamConfigHistory.importJson({ config_json: json, reason: 'Track checkout' }, superAdmin());
    expect(state.privacy.excluded_screens).not.toContain('Checkout');
    expect(state.privacy.excluded_components).toEqual(DEFAULT_PRIVACY.excluded_components);
  });

  it('refuses an import that turns screen recording on for someone without the Recording permission', async () => {
    const who = operator();
    const file = JSON.parse(await clickstreamConfigHistory.exportJson(who)) as Record<string, unknown>;
    const json = JSON.stringify({ ...file, features: { screen_recording: true } });
    expect(await codeOf(clickstreamConfigHistory.importJson({ config_json: json, reason: 'Sneak it in' }, who))).toBe('FORBIDDEN');
  });
});
