import { GraphQLError } from 'graphql';
import { z } from 'zod';
import { logs } from '@observability/log';
import { auditActorName } from '@utils/audit-actor';
import { runTableQuery, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import { validate } from '@utils/validate';
import { isHighCost, isShutDown, timesDefault, warningsOf, type WarningLimits } from './openaiModels.classify';
import { OpenAiModelModel, OpenAiModelSettingsModel, type IOpenAiModel, type IOpenAiModelSettings } from './openaiModels.model';
import { pinnedModels } from './openaiModels.pins';
import { clearOpenAiModelCache, defaultModelOf, loadCatalog } from './openaiModels.resolve';
import { openAiCredentials, readSettings, refreshRateCard, syncIfStale, syncOpenAiModels } from './openaiModels.sync';
import { DEFAULT_KINDS, isDefaultKind, isEffort, type OpenAiModelKind } from './openaiModels.types';

/**
 * The Tech portal's side of the catalogue — the model table, the switches, the
 * defaults, the efforts and the cost warnings — and the options every other
 * console's model picker offers.
 */

const badInput = (message: string) => new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT' } });
const notFound = () => new GraphQLError('OpenAI model not found', { extensions: { code: 'NOT_FOUND' } });

const TABLE: TableEntityConfig = {
  searchFields: ['model_id', 'successor'],
  sortFields: {
    model_id: 'model_id',
    enabled: 'enabled',
    available: 'available',
    input_per_1m: 'input_per_1m',
    output_per_1m: 'output_per_1m',
    context_tokens: 'context_tokens',
    shutdown_date: 'shutdown_date',
    released_at: 'released_at',
  },
  filterFields: {
    model_id: { type: 'string' },
    kinds: { type: 'enum' },
    efforts: { type: 'enum' },
    enabled: { type: 'boolean' },
    available: { type: 'boolean' },
    reasoning: { type: 'boolean' },
    input_per_1m: { type: 'number' },
    output_per_1m: { type: 'number' },
    context_tokens: { type: 'number' },
    released_at: { type: 'date' },
  },
  defaultSort: { enabled: -1, released_at: -1 },
};

interface View {
  limits: WarningLimits;
  defaults: IOpenAiModelSettings['defaults'];
  /** Rates a model of each kind is compared with. */
  reference: (kinds: readonly OpenAiModelKind[]) => IOpenAiModel | null;
  pins: ReadonlyMap<string, number>;
  now: Date;
}

const limitsOf = (settings: IOpenAiModelSettings): WarningLimits => ({
  high_input_per_1m: settings.high_input_per_1m,
  high_output_per_1m: settings.high_output_per_1m,
  shutdown_warn_days: settings.shutdown_warn_days,
});

/** What every row is judged against: the limits, the defaults and where models are pinned. */
async function viewOf(settings: IOpenAiModelSettings, withPins: boolean): Promise<View> {
  const ids = [...new Set(Object.values(settings.defaults))];
  const [rows, pins] = await Promise.all([
    OpenAiModelModel.find({ model_id: { $in: ids } }).lean<IOpenAiModel[]>(),
    withPins ? pinnedModels() : Promise.resolve(new Map<string, number>()),
  ]);
  const byId = new Map(rows.map((row) => [row.model_id, row]));
  const reference = (kinds: readonly OpenAiModelKind[]) => {
    const kind = DEFAULT_KINDS.find((k) => kinds.includes(k));
    return (kind && byId.get(settings.defaults[kind] ?? '')) || null;
  };
  return { limits: limitsOf(settings), defaults: settings.defaults, reference, pins, now: new Date() };
}

function modelPub(m: IOpenAiModel, view: View) {
  return {
    id: m.model_id,
    kinds: [...m.kinds],
    enabled: m.enabled,
    available: m.available && !isShutDown(m, view.now),
    reasoning: m.reasoning,
    efforts: [...m.efforts],
    effort: m.effort,
    default_effort: m.default_effort,
    default_for: DEFAULT_KINDS.filter((kind) => view.defaults[kind] === m.model_id),
    pinned_in: view.pins.get(m.model_id) ?? 0,
    input_per_1m: m.input_per_1m,
    output_per_1m: m.output_per_1m,
    cached_input_per_1m: m.cached_input_per_1m,
    per_minute: m.per_minute,
    per_1m_chars: m.per_1m_chars,
    price_source: m.price_source,
    high_cost: isHighCost(m, view.limits),
    times_default: timesDefault(m, view.reference(m.kinds)),
    context_tokens: m.context_tokens,
    max_output_tokens: m.max_output_tokens,
    shutdown_date: m.shutdown_date || null,
    successor: m.successor || null,
    released_at: m.released_at ? m.released_at.toISOString() : null,
    warnings: warningsOf(m, view.limits, view.now),
    updated_by_name: m.updated_by_name || null,
  };
}

export type PublicOpenAiModel = ReturnType<typeof modelPub>;

async function one(id: string): Promise<PublicOpenAiModel> {
  const [row, settings] = await Promise.all([OpenAiModelModel.findOne({ model_id: id }).lean<IOpenAiModel>(), readSettings()]);
  if (!row) throw notFound();
  return modelPub(row, await viewOf(settings, true));
}

async function findRow(id: string): Promise<IOpenAiModel> {
  const row = await OpenAiModelModel.findOne({ model_id: id }).lean<IOpenAiModel>();
  if (!row) throw notFound();
  return row;
}

async function saveRow(id: string, set: Partial<Pick<IOpenAiModel, 'enabled' | 'effort'>>, actorId: string): Promise<void> {
  const updated_by_name = await auditActorName(actorId);
  await OpenAiModelModel.findOneAndUpdate({ model_id: id }, { $set: { ...set, updated_by_id: actorId, updated_by_name } }, { new: true });
  clearOpenAiModelCache();
}

async function saveSettings(set: Record<string, unknown>, actorId: string): Promise<void> {
  const updated_by_name = await auditActorName(actorId);
  await OpenAiModelSettingsModel.findOneAndUpdate({ key: 'default' }, { $set: { ...set, updated_by_id: actorId, updated_by_name } }, { new: true, upsert: true });
  clearOpenAiModelCache();
}

/** Why a model cannot be offered, or null when it can. */
function refusal(row: IOpenAiModel, now = new Date()): string | null {
  const replacement = row.successor ? ` OpenAI replaces it with ${row.successor}.` : '';
  if (isShutDown(row, now)) return `OpenAI shut ${row.model_id} down on ${row.shutdown_date}.${replacement}`;
  return row.available ? null : `${row.model_id} is not in the list OpenAI returns for this API key.`;
}

const limitsInput = z.object({
  high_input_per_1m: z.number().min(0.01).max(10_000),
  high_output_per_1m: z.number().min(0.01).max(10_000),
  shutdown_warn_days: z.number().int().min(1).max(365),
});
export type OpenAiModelLimitsInput = z.infer<typeof limitsInput>;

export const openAiModelService = {
  /** Live first: a list older than an hour is read again before it is shown. */
  async catalog() {
    const { apiKey } = await openAiCredentials();
    let refreshError = '';
    if (apiKey) {
      await syncIfStale().catch((error: unknown) => {
        refreshError = error instanceof Error ? error.message : 'OpenAI could not be read';
      });
    }
    const settings = await readSettings();
    const [total, enabled, snapshot, view] = await Promise.all([
      OpenAiModelModel.countDocuments({ available: true }),
      OpenAiModelModel.countDocuments({ enabled: true }),
      loadCatalog(),
      viewOf(settings, false),
    ]);
    const defaults = DEFAULT_KINDS.map((kind) => {
      const chosen = settings.defaults[kind] ?? '';
      const row = snapshot?.models.get(chosen);
      return {
        kind,
        model: chosen,
        // What calls of this kind run on right now; differs once OpenAI closes the chosen one.
        runs_on: snapshot ? defaultModelOf(kind, snapshot, view.now) : chosen,
        details: row ? modelPub(row, view) : null,
      };
    });
    return {
      configured: Boolean(apiKey),
      total,
      enabled,
      defaults,
      ...view.limits,
      synced_at: settings.synced_at ? settings.synced_at.toISOString() : null,
      price_synced_at: settings.price_synced_at ? settings.price_synced_at.toISOString() : null,
      sync_error: refreshError || settings.sync_error || null,
      source_errors: [...settings.source_errors],
    };
  },

  async sync() {
    await syncOpenAiModels();
    return this.catalog();
  },

  async table(input?: TableQueryInput | null) {
    const settings = await readSettings();
    const [page, view] = await Promise.all([runTableQuery<IOpenAiModel>(OpenAiModelModel, {}, input, TABLE), viewOf(settings, true)]);
    return { rows: page.docs.map((doc) => modelPub(doc, view)), total: page.total, page: page.page, page_size: page.page_size };
  },

  /** The switched-on models of one kind — what a picker offers — and its default. */
  async options(kind: OpenAiModelKind) {
    const settings = await readSettings();
    const [rows, view, snapshot] = await Promise.all([
      OpenAiModelModel.find({ enabled: true, available: true, kinds: kind }).sort({ released_at: -1, model_id: 1 }).lean<IOpenAiModel[]>(),
      viewOf(settings, false),
      loadCatalog(),
    ]);
    return {
      kind,
      default_model: snapshot && isDefaultKind(kind) ? defaultModelOf(kind, snapshot, view.now) : '',
      options: rows.filter((row) => !isShutDown(row, view.now)).map((row) => modelPub(row, view)),
    };
  },

  /** Named models with their price, efforts and warnings, by id — for a console that keeps its own list. */
  async describe(ids: readonly string[]): Promise<Map<string, PublicOpenAiModel>> {
    if (ids.length === 0) return new Map();
    const settings = await readSettings();
    const [rows, view] = await Promise.all([OpenAiModelModel.find({ model_id: { $in: ids } }).lean<IOpenAiModel[]>(), viewOf(settings, false)]);
    return new Map(rows.map((row) => [row.model_id, modelPub(row, view)]));
  },

  async setEnabled(id: string, enabled: boolean, actorId: string) {
    const row = await findRow(id);
    if (enabled) {
      const reason = refusal(row);
      if (reason) throw badInput(reason);
    } else {
      const { defaults } = await readSettings();
      const kinds = DEFAULT_KINDS.filter((kind) => defaults[kind] === id);
      if (kinds.length) throw badInput(`${id} is a default model (${kinds.join(', ')}). Choose another default first.`);
    }
    await saveRow(id, { enabled }, actorId);
    if (enabled) await refreshRateCard();
    logs.server.info('openaiModels', 'setEnabled', { model: id, enabled, user_id: actorId });
    return one(id);
  },

  async setEffort(id: string, effort: string, actorId: string) {
    const row = await findRow(id);
    if (effort && !(isEffort(effort) && row.efforts.includes(effort))) {
      const offered = row.efforts.length ? `It takes: ${row.efforts.join(', ')}.` : 'It takes no effort setting.';
      throw badInput(`${id} does not support the effort "${effort}". ${offered}`);
    }
    await saveRow(id, { effort }, actorId);
    logs.server.info('openaiModels', 'setEffort', { model: id, effort, user_id: actorId });
    return one(id);
  },

  /** Choosing a default also switches the model on: a default nobody can pick would be a trap. */
  async setDefault(kind: string, id: string, actorId: string) {
    if (!isDefaultKind(kind)) throw badInput('This kind of model has no default.');
    const row = await findRow(id);
    if (!row.kinds.includes(kind)) throw badInput(`${id} cannot be used for ${kind}.`);
    const reason = refusal(row);
    if (reason) throw badInput(reason);
    if (!row.enabled) await saveRow(id, { enabled: true }, actorId);
    await saveSettings({ [`defaults.${kind}`]: id }, actorId);
    await refreshRateCard();
    logs.server.info('openaiModels', 'setDefault', { kind, model: id, user_id: actorId });
    return this.catalog();
  },

  async updateLimits(input: OpenAiModelLimitsInput, actorId: string) {
    await saveSettings(await validate(limitsInput, input), actorId);
    return this.catalog();
  },
};
