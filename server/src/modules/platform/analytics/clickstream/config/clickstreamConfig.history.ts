import { GraphQLError } from 'graphql';
import { z } from 'zod';
import { auditActorName } from '@utils/audit-actor';
import { withTransaction } from '@utils/mongoTransaction';
import { validate } from '@utils/validate';
import { recordClickstreamAudit } from '../audit/clickstreamAudit.recorder';
import { assertClickstream, type ClickstreamActor } from '../access/clickstreamAccess';
import { clickstreamEnvironment } from '../clickstream.features';
import { DEFAULT_PRIVACY } from './clickstreamConfig.defaults';
import { ClickstreamConfigVersionModel, ClickstreamRuleModel, ClickstreamSettingsModel } from './clickstreamConfig.model';
import { forgetConfigState, getConfigState, loadSettingsDocument, type ConfigState, type PlainRule } from './clickstreamConfig.store';
import { importSchema, limitsSchema, privacySchema, quotasSchema, reasonOnly, recordingSchema, retentionSchema, ruleSchema, type RuleInput } from './clickstreamConfig.validators';
import { assertKeepsSensitiveScreens, clickstreamConfigService } from './clickstreamConfig.service';

/**
 * The configuration's past and its portable form: the version list, a rollback
 * to any version, and export / import of the whole configuration as JSON (to
 * copy staging's validated setup to production, or keep a backup). Import and
 * rollback run every value through the same validators a manual save does, so
 * neither can bring in what the console would refuse, and both replace the
 * configuration in one transaction.
 */

const EXPORT_FORMAT = 'duncit.clickstream.config';
const EXPORT_VERSION = 1;

const exportedFile = z
  .object({
    format: z.literal(EXPORT_FORMAT),
    format_version: z.literal(EXPORT_VERSION),
    exported_from: z.string().optional(),
    features: z.record(z.string(), z.boolean()),
    limits: limitsSchema,
    recording: recordingSchema,
    quotas: quotasSchema,
    privacy: privacySchema,
    retention: retentionSchema,
    rules: z.array(z.record(z.string(), z.unknown())).max(1_000),
  })
  .passthrough();

type ExportedFile = z.infer<typeof exportedFile>;

const badInput = (message: string) => new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT' } });

const iso = (value: Date | string | null | undefined): string | null => (value ? new Date(value).toISOString() : null);

/** A stored rule as the rule validator takes it. */
function portableRule(rule: PlainRule) {
  return {
    scope: rule.scope,
    match: rule.match,
    platform: rule.platform,
    features: rule.features,
    sample_rate: rule.sample_rate,
    enabled: rule.enabled,
    starts_at: iso(rule.starts_at),
    expires_at: iso(rule.expires_at),
    reason: rule.reason,
  };
}

function portable(state: ConfigState, keepPeople: boolean) {
  return {
    format: EXPORT_FORMAT,
    format_version: EXPORT_VERSION,
    exported_from: state.environment,
    exported_version: state.version,
    exported_at: new Date().toISOString(),
    features: state.features,
    limits: state.limits,
    recording: state.recording,
    quotas: state.quotas,
    privacy: state.privacy,
    retention: state.retention,
    // Rules naming one person never leave the environment: a person in staging is not the same person in production.
    rules: state.rules.filter((rule) => keepPeople || rule.scope !== 'USER').map(portableRule),
  };
}

async function validRules(file: ExportedFile, reason: string): Promise<RuleInput[]> {
  const rules: RuleInput[] = [];
  for (const raw of file.rules) {
    const own = typeof raw.reason === 'string' && raw.reason.trim().length >= 3 ? raw.reason : reason;
    rules.push(await validate(ruleSchema, { ...raw, id: undefined, reason: own }));
  }
  return rules;
}

/** Replaces the settings and every rule with the given ones, in one transaction. */
async function replaceAll(file: ExportedFile, reason: string, actor: ClickstreamActor): Promise<void> {
  const rules = await validRules(file, reason);
  const turnsOnCapture = [file.features, ...rules.map((rule) => rule.features)].some((features) => features.screen_recording || features.ui_snapshots);
  if (turnsOnCapture) await assertClickstream(actor, 'clickstream.recording_config.manage', 'importClickstreamConfig');
  // A file that leaves the lists out keeps the shipped ones — never an empty list by omission.
  const privacy = {
    excluded_screens: file.privacy.excluded_screens ?? DEFAULT_PRIVACY.excluded_screens,
    excluded_components: file.privacy.excluded_components ?? DEFAULT_PRIVACY.excluded_components,
  };
  await assertKeepsSensitiveScreens({ privacy, reason }, actor);
  // The update below changes the settings in place, so they must exist even in an environment nobody has opened.
  await loadSettingsDocument();
  await withTransaction(async (session) => {
    await ClickstreamSettingsModel.updateOne(
      { environment: clickstreamEnvironment() },
      { $set: { features: file.features, limits: file.limits, recording: file.recording, quotas: file.quotas, privacy, retention: file.retention } },
      { session }
    );
    await ClickstreamRuleModel.deleteMany({}, { session });
    if (rules.length > 0) {
      await ClickstreamRuleModel.insertMany(
        rules.map(({ id: _ignored, ...rule }) => ({ ...rule, created_by_id: actor.id, updated_by_id: actor.id })),
        { session }
      );
    }
  });
  forgetConfigState();
}

function parseExport(json: string): ExportedFile {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    throw badInput('The file is not valid JSON.');
  }
  const result = exportedFile.safeParse(parsed);
  if (!result.success) throw badInput(`This is not a Clickstream configuration export: ${result.error.issues[0]?.message ?? 'unknown shape'}`);
  return result.data;
}

export const clickstreamConfigHistory = {
  async versions(limit = 50) {
    const rows = await ClickstreamConfigVersionModel.find({ environment: clickstreamEnvironment() })
      .sort({ version: -1 })
      .limit(Math.min(Math.max(limit, 1), 200))
      .select('version action reason summary changed_by_id created_at')
      .lean();
    return Promise.all(
      rows.map(async (row) => ({
        version: row.version,
        action: row.action,
        reason: row.reason,
        summary: row.summary,
        changed_by_name: await auditActorName(row.changed_by_id || null),
        created_at: row.created_at.toISOString(),
      }))
    );
  },

  async exportJson(actor: ClickstreamActor): Promise<string> {
    const state = await getConfigState();
    await recordClickstreamAudit({ category: 'EXPORT', action: 'exportClickstreamConfig', actor, scope: { version: state.version } });
    return JSON.stringify(portable(state, false), null, 2);
  },

  async importJson(raw: unknown, actor: ClickstreamActor): Promise<ConfigState> {
    const input = await validate(importSchema, raw);
    const file = parseExport(input.config_json);
    await replaceAll(file, input.reason, actor);
    const summary = `Imported from ${file.exported_from ?? 'a file'}`;
    await recordClickstreamAudit({ category: 'CONFIG', action: 'importClickstreamConfig', actor, reason: input.reason, scope: { from: file.exported_from ?? '' } });
    return clickstreamConfigService.recordChange('IMPORT', input.reason, summary, actor);
  },

  /** Puts a past version back as the newest one — the history keeps both. */
  async rollback(version: number, raw: unknown, actor: ClickstreamActor): Promise<ConfigState> {
    const { reason } = await validate(reasonOnly, raw);
    const row = await ClickstreamConfigVersionModel.findOne({ environment: clickstreamEnvironment(), version }).lean();
    if (!row) throw new GraphQLError(`Version ${version} does not exist.`, { extensions: { code: 'NOT_FOUND' } });
    // Snapshots written before empty switch maps were kept have no `features`: none were switched then.
    const file = exportedFile.parse(portable({ features: {}, ...row.snapshot } as unknown as ConfigState, true));
    await replaceAll(file, reason, actor);
    await recordClickstreamAudit({ category: 'CONFIG', action: 'rollbackClickstreamConfig', actor, reason, scope: { to_version: version } });
    return clickstreamConfigService.recordChange('ROLLBACK', reason, `Rolled back to version ${version}`, actor);
  },
};
