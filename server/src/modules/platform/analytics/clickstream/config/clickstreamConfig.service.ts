import { GraphQLError } from 'graphql';
import { validate } from '@utils/validate';
import { recordClickstreamAudit } from '../audit/clickstreamAudit.recorder';
import { assertClickstream, SUPER_ADMIN, type ClickstreamActor } from '../access/clickstreamAccess';
import { clickstreamEnvironment } from '../clickstream.features';
import { DEFAULT_LIMITS, DEFAULT_PRIVACY, DEFAULT_QUOTAS, DEFAULT_RECORDING, DEFAULT_RETENTION } from './clickstreamConfig.defaults';
import { ClickstreamConfigVersionModel, ClickstreamRuleModel, ClickstreamSettingsModel } from './clickstreamConfig.model';
import { forgetConfigState, getConfigState, loadSettingsDocument, plainRule, stateOf, type ConfigState } from './clickstreamConfig.store';
import { reasonOnly, ruleSchema, settingsPatchSchema, toggleSchema, type RuleInput, type SettingsPatch } from './clickstreamConfig.validators';

/**
 * Every change to the Clickstream configuration goes through here: it checks
 * the finer permission a change needs, bumps the version, writes the snapshot
 * the history and rollback read, writes the audit row, and forgets the cache so
 * the apps get the change on their next refresh.
 */

/** Pixel capture: switching it on is the Recording permission's, which an AI never holds. */
const PIXEL_CAPTURE = new Set(['screen_recording', 'ui_snapshots']);

const conflict = (message: string) => new GraphQLError(message, { extensions: { code: 'CONFLICT' } });
const notFound = (message: string) => new GraphQLError(message, { extensions: { code: 'NOT_FOUND' } });

async function assertMayTurnOn(actor: ClickstreamActor, features: Record<string, boolean> | undefined, operation: string) {
  const capture = Object.entries(features ?? {}).some(([key, on]) => on && PIXEL_CAPTURE.has(key));
  if (capture) await assertClickstream(actor, 'clickstream.recording_config.manage', operation);
}

/** The snapshot after a change: the new version, everything as it now stands. */
async function snapshot(action: string, reason: string, summary: string, actor: ClickstreamActor): Promise<ConfigState> {
  forgetConfigState();
  // A rule can be the first change in an environment nobody has read yet: make its settings first.
  await loadSettingsDocument();
  const settings = await ClickstreamSettingsModel.findOneAndUpdate(
    { environment: clickstreamEnvironment() },
    { $inc: { version: 1 }, $set: { updated_by_id: actor.id } },
    { new: true }
  ).orFail();
  const rules = await ClickstreamRuleModel.find().sort({ scope: 1, match: 1 });
  const state = stateOf(settings, rules);
  await ClickstreamConfigVersionModel.create({
    environment: state.environment,
    version: state.version,
    snapshot: state,
    action,
    reason,
    summary: summary.slice(0, 2000),
    changed_by_id: actor.id,
  });
  forgetConfigState();
  return state;
}

const describe = (patch: Record<string, unknown>) =>
  Object.entries(patch)
    .filter(([key]) => key !== 'reason' && key !== 'expected_version')
    .map(([key, value]) => `${key}: ${JSON.stringify(value)}`)
    .join('; ');

function settingsUpdate(patch: SettingsPatch, current: ConfigState): Record<string, unknown> {
  const set: Record<string, unknown> = {};
  if (patch.features) for (const [key, on] of Object.entries(patch.features)) set[`features.${key}`] = on;
  if (patch.limits) set.limits = { ...current.limits, ...patch.limits };
  if (patch.recording) set.recording = { ...current.recording, ...patch.recording };
  if (patch.quotas) set.quotas = { ...current.quotas, ...patch.quotas };
  if (patch.privacy?.excluded_screens) set['privacy.excluded_screens'] = [...new Set(patch.privacy.excluded_screens)];
  if (patch.privacy?.excluded_components) set['privacy.excluded_components'] = [...new Set(patch.privacy.excluded_components)];
  if (patch.retention) for (const [key, days] of Object.entries(patch.retention)) set[`retention.${key}`] = days;
  return set;
}

/**
 * The shipped exclusions cover sign-in, payment, chat and personal-details
 * screens (spec §18). Lifting one is a decision only the Super Admin makes, a
 * person, never an AI.
 */
export async function assertKeepsSensitiveScreens(patch: SettingsPatch, actor: ClickstreamActor) {
  const screens = patch.privacy?.excluded_screens;
  if (!screens) return;
  const lifted = DEFAULT_PRIVACY.excluded_screens.filter((screen) => !screens.includes(screen));
  if (lifted.length === 0) return;
  if (actor.kind === 'HUMAN' && actor.roles.includes(SUPER_ADMIN)) return;
  await recordClickstreamAudit({ category: 'SECURITY', action: 'updateClickstreamConfig', outcome: 'DENIED', actor, message: `Lifting sensitive exclusions: ${lifted.join(', ')}` });
  throw new GraphQLError('Only the Super Admin can lift a sensitive screen exclusion.', { extensions: { code: 'FORBIDDEN' } });
}

async function assertSettingsPermissions(patch: SettingsPatch, actor: ClickstreamActor) {
  await assertKeepsSensitiveScreens(patch, actor);
  await assertMayTurnOn(actor, patch.features, 'updateClickstreamConfig');
  if (patch.recording) await assertClickstream(actor, 'clickstream.recording_config.manage', 'updateClickstreamConfig');
  if (patch.quotas) await assertClickstream(actor, 'clickstream.storage.manage', 'updateClickstreamConfig');
  if (patch.retention) await assertClickstream(actor, 'clickstream.retention.manage', 'updateClickstreamConfig');
}

export const clickstreamConfigService = {
  current: () => getConfigState(),

  /** Bumps the version and writes the snapshot for a change made elsewhere (import, rollback). */
  recordChange: (action: string, reason: string, summary: string, actor: ClickstreamActor) => snapshot(action, reason, summary, actor),

  async updateSettings(raw: unknown, actor: ClickstreamActor): Promise<ConfigState> {
    const patch = await validate(settingsPatchSchema, raw);
    await assertSettingsPermissions(patch, actor);
    const current = await getConfigState();
    if (patch.expected_version !== undefined && patch.expected_version !== current.version) {
      throw conflict(`The configuration changed since you opened it (now version ${current.version}). Reload and try again.`);
    }
    const before = { features: current.features, limits: current.limits, recording: current.recording, quotas: current.quotas, retention: current.retention };
    await ClickstreamSettingsModel.updateOne({ environment: current.environment }, { $set: settingsUpdate(patch, current) });
    const summary = describe(patch);
    const state = await snapshot('UPDATE_SETTINGS', patch.reason, summary, actor);
    await recordClickstreamAudit({ category: 'CONFIG', action: 'updateClickstreamConfig', actor, reason: patch.reason, before, after: { summary }, scope: { version: state.version } });
    return state;
  },

  /**
   * One switch at the global level. With `expires_at`, it is a temporary
   * activation instead: a GLOBAL-strength rule that ends on its own, leaving
   * the saved switch as it was.
   */
  async toggleFeature(raw: unknown, actor: ClickstreamActor): Promise<ConfigState> {
    const input = await validate(toggleSchema, raw);
    await assertMayTurnOn(actor, { [input.key]: input.enabled }, 'toggleClickstreamFeature');
    const current = await getConfigState();
    if (input.expires_at) {
      if (input.expires_at <= new Date()) throw new GraphQLError('The end must be in the future.', { extensions: { code: 'BAD_USER_INPUT' } });
      await ClickstreamRuleModel.create({
        scope: 'GLOBAL', match: '*', features: { [input.key]: input.enabled }, expires_at: input.expires_at,
        reason: input.reason, created_by_id: actor.id, updated_by_id: actor.id,
      });
    } else {
      await ClickstreamSettingsModel.updateOne({ environment: current.environment }, { $set: { [`features.${input.key}`]: input.enabled } });
    }
    const summary = `${input.key} ${input.enabled ? 'on' : 'off'}${input.expires_at ? ` until ${input.expires_at.toISOString()}` : ''}`;
    const state = await snapshot('TOGGLE_FEATURE', input.reason, summary, actor);
    await recordClickstreamAudit({
      category: 'CONFIG', action: 'toggleClickstreamFeature', actor, reason: input.reason,
      before: { [input.key]: current.features[input.key] ?? null }, after: { [input.key]: input.enabled, expires_at: input.expires_at?.toISOString() ?? null },
    });
    return state;
  },

  async saveRule(raw: unknown, actor: ClickstreamActor) {
    const input: RuleInput = await validate(ruleSchema, raw);
    await assertMayTurnOn(actor, input.features, 'saveClickstreamRule');
    const fields = {
      scope: input.scope, match: input.match, platform: input.platform, features: input.features, sample_rate: input.sample_rate,
      enabled: input.enabled, starts_at: input.starts_at, expires_at: input.expires_at, reason: input.reason, updated_by_id: actor.id,
    };
    const before = input.id ? await ClickstreamRuleModel.findById(input.id) : null;
    if (input.id && !before) throw notFound('That rule no longer exists.');
    const rule = before
      ? await ClickstreamRuleModel.findByIdAndUpdate(input.id, { $set: fields }, { new: true }).orFail()
      : await ClickstreamRuleModel.create({ ...fields, created_by_id: actor.id });
    await snapshot(before ? 'UPDATE_RULE' : 'CREATE_RULE', input.reason, `${input.scope} ${input.match}: ${JSON.stringify(input.features)}`, actor);
    await recordClickstreamAudit({
      category: 'CONFIG', action: 'saveClickstreamRule', actor, reason: input.reason,
      before: before ? { ...plainRule(before) } : null, after: { ...plainRule(rule) },
      scope: input.scope === 'USER' ? { user_id: input.match } : { scope: input.scope, match: input.match },
    });
    return plainRule(rule);
  },

  async deleteRule(id: string, raw: unknown, actor: ClickstreamActor): Promise<boolean> {
    const { reason } = await validate(reasonOnly, raw);
    const rule = await ClickstreamRuleModel.findByIdAndDelete(id);
    if (!rule) throw notFound('That rule no longer exists.');
    await snapshot('DELETE_RULE', reason, `${rule.scope} ${rule.match} removed`, actor);
    await recordClickstreamAudit({ category: 'CONFIG', action: 'deleteClickstreamRule', actor, reason, before: { ...plainRule(rule) } });
    return true;
  },

  /** Stops all collection and capture on every app at once. Anyone who manages config may pull it; it never needs more. */
  async emergencyDisable(raw: unknown, actor: ClickstreamActor): Promise<ConfigState> {
    const { reason } = await validate(reasonOnly, raw);
    await loadSettingsDocument();
    await ClickstreamSettingsModel.updateOne(
      { environment: clickstreamEnvironment() },
      { $set: { kill_switch: { active: true, reason, by_id: actor.id, at: new Date() } } }
    );
    const state = await snapshot('EMERGENCY_DISABLE', reason, 'Emergency kill switch on', actor);
    await recordClickstreamAudit({ category: 'CONFIG', action: 'emergencyDisableClickstream', actor, reason, after: { kill_switch: true } });
    return state;
  },

  async clearEmergency(raw: unknown, actor: ClickstreamActor): Promise<ConfigState> {
    const { reason } = await validate(reasonOnly, raw);
    await ClickstreamSettingsModel.updateOne(
      { environment: clickstreamEnvironment() },
      { $set: { kill_switch: { active: false, reason: '', by_id: actor.id, at: new Date() } } }
    );
    const state = await snapshot('EMERGENCY_CLEAR', reason, 'Emergency kill switch off', actor);
    await recordClickstreamAudit({ category: 'CONFIG', action: 'clearClickstreamEmergency', actor, reason, after: { kill_switch: false } });
    return state;
  },

  /**
   * Sampling: the default rates (limits), or — with a scope — a rule that
   * samples one platform, version or segment differently, optionally for a while.
   */
  async manageSampling(
    input: { sample_rate?: number | null; replay_sample_rate?: number | null; scope?: string | null; match?: string | null; expires_at?: string | null; reason: string },
    actor: ClickstreamActor
  ): Promise<ConfigState> {
    if (input.scope) {
      if (input.sample_rate === undefined || input.sample_rate === null) {
        throw new GraphQLError('A scoped sampling rule needs a sample_rate.', { extensions: { code: 'BAD_USER_INPUT' } });
      }
      await this.saveRule(
        { scope: input.scope, match: input.match ?? '', features: {}, sample_rate: input.sample_rate, expires_at: input.expires_at ?? null, reason: input.reason },
        actor
      );
      return getConfigState();
    }
    const limits: Record<string, number> = {};
    if (typeof input.sample_rate === 'number') limits.sample_rate = input.sample_rate;
    if (typeof input.replay_sample_rate === 'number') limits.replay_sample_rate = input.replay_sample_rate;
    return this.updateSettings({ limits, reason: input.reason }, actor);
  },

  /** Adds or removes privacy exclusions — screens and components nothing is ever collected on. */
  async manageExclusions(
    input: { add_screens?: string[] | null; remove_screens?: string[] | null; add_components?: string[] | null; remove_components?: string[] | null; reason: string },
    actor: ClickstreamActor
  ): Promise<ConfigState> {
    const current = await getConfigState();
    const apply = (list: readonly string[], add?: string[] | null, remove?: string[] | null) => {
      const removing = new Set((remove ?? []).map((item) => item.trim()));
      return [...new Set([...list, ...(add ?? []).map((item) => item.trim())])].filter((item) => item && !removing.has(item));
    };
    return this.updateSettings(
      {
        privacy: {
          excluded_screens: apply(current.privacy.excluded_screens, input.add_screens, input.remove_screens),
          excluded_components: apply(current.privacy.excluded_components, input.add_components, input.remove_components),
        },
        reason: input.reason,
      },
      actor
    );
  },

  /** Every value back to its default; rules and the kill switch stay (they are decisions, not defaults). */
  async resetDefaults(raw: unknown, actor: ClickstreamActor): Promise<ConfigState> {
    const { reason } = await validate(reasonOnly, raw);
    const before = await getConfigState();
    await ClickstreamSettingsModel.updateOne(
      { environment: before.environment },
      { $set: { features: {}, limits: DEFAULT_LIMITS, recording: DEFAULT_RECORDING, quotas: DEFAULT_QUOTAS, privacy: DEFAULT_PRIVACY, retention: DEFAULT_RETENTION } }
    );
    const state = await snapshot('RESET_DEFAULTS', reason, 'Every value reset to its default', actor);
    await recordClickstreamAudit({ category: 'CONFIG', action: 'resetClickstreamConfig', actor, reason, before: { features: before.features } });
    return state;
  },
};
