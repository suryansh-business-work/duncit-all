import { isShutDown } from '@modules/ai/openaiModels/openaiModels.classify';
import type { IOpenAiModel } from '@modules/ai/openaiModels/openaiModels.model';
import { defaultModelOf, loadCatalog, type CatalogSnapshot } from '@modules/ai/openaiModels/openaiModels.resolve';
import { SEED_DEFAULTS } from '@modules/ai/openaiModels/openaiModels.types';
import type { IntelModelOption, IntelSettings } from './intelSettings.types';

/**
 * The chat models Duncit Intel offers: every OpenAI chat model switched on in
 * the Tech portal, with Intel's own label, on/off and default where Settings ›
 * AI Models sets one. A model switched on there shows up here by itself; one
 * switched off, or closed by OpenAI, leaves.
 *
 * Intel answers may read attached images, so its default is the Tech portal's
 * default for reading images. Gemini models are Intel's own: the Tech portal's
 * switches cover OpenAI only.
 */

const isGemini = (id: string): boolean => id.startsWith('gemini-');

const offered = (row: IOpenAiModel, now: Date): boolean => row.enabled && row.available && row.kinds.includes('CHAT') && !isShutDown(row, now);

function withOneDefault(models: IntelModelOption[], preferred: readonly string[]): IntelModelOption[] {
  const chosen = preferred.find((id) => models.some((m) => m.id === id)) ?? models[0]?.id;
  return models.map((m) => ({ ...m, is_default: m.id === chosen }));
}

/** What Intel shows before the catalogue was ever read: its own list, or the model it shipped with. */
function withoutCatalog(settings: IntelSettings): IntelModelOption[] {
  const own = settings.models.filter((m) => m.enabled);
  if (own.length) return withOneDefault(own, own.filter((m) => m.is_default).map((m) => m.id));
  return [{ id: SEED_DEFAULTS.VISION, label: SEED_DEFAULTS.VISION, enabled: true, is_default: true }];
}

function fromCatalog(settings: IntelSettings, catalog: CatalogSnapshot, now: Date): IntelModelOption[] {
  const stored = new Map(settings.models.map((m) => [m.id, m]));
  const rows = [...catalog.models.values()].filter((row) => offered(row, now));
  rows.sort((a, b) => (b.released_at?.getTime() ?? 0) - (a.released_at?.getTime() ?? 0));
  const models = [
    ...rows.map((row) => stored.get(row.model_id) ?? { id: row.model_id, label: row.model_id, enabled: true, is_default: false }),
    ...settings.models.filter((m) => isGemini(m.id)),
  ].filter((m) => m.enabled);
  const own = models.filter((m) => m.is_default).map((m) => m.id);
  return withOneDefault(models, [...own, defaultModelOf('VISION', catalog, now), defaultModelOf('CHAT', catalog, now)]);
}

export async function intelModels(settings: IntelSettings, now = new Date()): Promise<IntelModelOption[]> {
  const catalog = await loadCatalog();
  const models = catalog?.models.size ? fromCatalog(settings, catalog, now) : [];
  return models.length ? models : withoutCatalog(settings);
}

/** The model a new chat starts on. There is always one: `intelModels` is never empty and marks exactly one. */
export function defaultIntelModel(models: readonly IntelModelOption[]): string {
  const [chosen] = models.filter((m) => m.is_default);
  return chosen.id;
}

/** The requested model while it is on offer, else the default. */
export async function pickModel(requested: string, settings: IntelSettings): Promise<string> {
  const models = await intelModels(settings);
  return models.some((m) => m.id === requested) ? requested : defaultIntelModel(models);
}

/** The model "Deep think" switches a chat to, when the Tech portal has a default for it that Intel offers. */
export async function intelDeepThinkModel(models: readonly IntelModelOption[], now = new Date()): Promise<string> {
  const catalog = await loadCatalog();
  if (!catalog) return '';
  const chosen = defaultModelOf('REASONING', catalog, now);
  if (models.some((m) => m.id === chosen)) return chosen;
  return models.find((m) => catalog.models.get(m.id)?.reasoning)?.id ?? '';
}
