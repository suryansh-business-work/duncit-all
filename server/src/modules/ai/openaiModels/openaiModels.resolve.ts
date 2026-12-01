import mongoose from 'mongoose';
import { logs } from '@observability/log';
import { isShutDown, looksLikeReasoning } from './openaiModels.classify';
import { OpenAiModelModel, OpenAiModelSettingsModel, type IOpenAiModel, type IOpenAiModelSettings } from './openaiModels.model';
import type { OpenAiModelKind } from './openaiModels.types';

/**
 * Which model, and which effort, one OpenAI call runs on — read by the funnel
 * (services/openai) before every call, so the defaults chosen in the Tech
 * portal apply to every feature without a call site naming them.
 *
 *  - a call that pins no model runs on the default of its kind;
 *  - a pinned model that was switched off, or that OpenAI closed, is replaced
 *    by that default instead of failing the feature;
 *  - a default OpenAI closed is replaced by the successor OpenAI names.
 *
 * Embeddings are the exception: vectors of two models cannot be compared, so a
 * pinned embedding model is never replaced.
 *
 * Reads nothing without a database connection and fails open: with no catalogue
 * a call runs exactly as it was pinned.
 */

const CACHE_MS = 30_000;
const MAX_SUCCESSORS = 4;

export interface CatalogSnapshot {
  models: Map<string, IOpenAiModel>;
  defaults: IOpenAiModelSettings['defaults'];
}

export interface ResolveRequest {
  /** The model the call site or the prompt pins; '' for none. */
  pinned?: string;
  kind: OpenAiModelKind;
  /** What an unpinned call ran on before there was a catalogue. */
  fallback: string;
  /** The effort this one call asks for; the model's own setting when omitted. */
  effort?: string;
}

export interface ResolvedModel {
  model: string;
  /** '' sends no effort — the model has none, or OpenAI's own default applies. */
  effort: string;
  reasoning: boolean;
  maxOutputTokens: number | null;
}

let cache: { at: number; value: CatalogSnapshot } | null = null;

/** Forget the cached catalogue — called after any change to it. */
export function clearOpenAiModelCache(): void {
  cache = null;
}

/** Every model and the defaults, as stored now. */
export async function readCatalog(): Promise<CatalogSnapshot> {
  const [models, settings] = await Promise.all([
    OpenAiModelModel.find().lean<IOpenAiModel[]>(),
    OpenAiModelSettingsModel.findOne({ key: 'default' }).lean<IOpenAiModelSettings>(),
  ]);
  return { models: new Map(models.map((m) => [m.model_id, m])), defaults: settings?.defaults ?? {} };
}

/** The same, cached for a short window; null when it cannot be read. */
export async function loadCatalog(): Promise<CatalogSnapshot | null> {
  if (mongoose.connection.readyState !== 1) return null;
  if (cache && Date.now() - cache.at < CACHE_MS) return cache.value;
  try {
    const value = await readCatalog();
    cache = { at: Date.now(), value };
    return value;
  } catch (error) {
    logs.server.warn('openaiModels', 'loadCatalog', { error, msg: 'OpenAI model catalogue unreadable — calls run as pinned' });
    return null;
  }
}

const isLive = (model: IOpenAiModel | undefined, now: Date): boolean => Boolean(model?.available && !isShutDown(model, now));

/** The model itself while OpenAI serves it, else the replacement OpenAI names, followed a few steps. */
export function liveModel(id: string, models: ReadonlyMap<string, IOpenAiModel>, now: Date): string {
  let current = id;
  for (let step = 0; step < MAX_SUCCESSORS; step += 1) {
    const row = models.get(current);
    // A successor this key cannot call is no replacement.
    if (!row) break;
    if (isLive(row, now)) return current;
    if (!row.successor) break;
    current = row.successor;
  }
  return id;
}

/** The cheapest switched-on model of a kind that OpenAI still serves — the last resort for a closed default. */
function cheapestLive(kind: OpenAiModelKind, models: ReadonlyMap<string, IOpenAiModel>, now: Date): string {
  const open = [...models.values()].filter((m) => m.enabled && m.kinds.includes(kind) && isLive(m, now));
  open.sort((a, b) => (a.output_per_1m ?? Number.MAX_VALUE) - (b.output_per_1m ?? Number.MAX_VALUE));
  return open[0]?.model_id ?? '';
}

/** The default of a kind that will actually answer. '' when the kind has none. */
export function defaultModelOf(kind: OpenAiModelKind, catalog: CatalogSnapshot, now: Date): string {
  const chosen = catalog.defaults[kind];
  if (!chosen) return '';
  const live = liveModel(chosen, catalog.models, now);
  const row = catalog.models.get(live);
  // OpenAI sometimes names a replacement of another kind (a realtime model for a speech one).
  if (!row || (isLive(row, now) && row.kinds.includes(kind))) return live;
  return cheapestLive(kind, catalog.models, now) || chosen;
}

function pickModel(req: ResolveRequest, catalog: CatalogSnapshot, now: Date): string {
  const pinned = req.pinned?.trim() ?? '';
  const standard = defaultModelOf(req.kind, catalog, now);
  if (!pinned) return standard || req.fallback;
  const row = catalog.models.get(pinned);
  const usable = !row || (row.enabled && isLive(row, now));
  if (usable || req.kind === 'EMBEDDING') return pinned;
  return standard || liveModel(pinned, catalog.models, now);
}

/** The effort to send: what the call asked for when the model takes it, else the model's own setting. */
export function effortFor(row: Pick<IOpenAiModel, 'efforts' | 'effort'> | undefined, asked: string | undefined): string {
  if (!row) return '';
  if (asked && row.efforts.includes(asked as IOpenAiModel['efforts'][number])) return asked;
  return row.efforts.includes(row.effort as IOpenAiModel['efforts'][number]) ? row.effort : '';
}

export async function resolveOpenAiModel(req: ResolveRequest, now = new Date()): Promise<ResolvedModel> {
  const catalog = await loadCatalog();
  const model = catalog ? pickModel(req, catalog, now) : req.pinned?.trim() || req.fallback;
  const row = catalog?.models.get(model);
  return {
    model,
    effort: effortFor(row, req.effort),
    reasoning: row ? row.reasoning : looksLikeReasoning(model),
    maxOutputTokens: row?.max_output_tokens ?? null,
  };
}
