import { AskDuncitSettingsModel } from '@modules/ai/askDuncit/settings/askDuncitSettings.model';
import { INTEL_SETTINGS_DEFAULTS } from '@modules/ai/intel/settings/intelSettings.defaults';
import { IntelSettingsModel } from '@modules/ai/intel/settings/intelSettings.model';
import { AiPromptModel } from '@modules/ai/prompt/prompt.model';

/**
 * The places that name a model of their own instead of following the default:
 * AI Library prompts, Ask Duncit's settings and Duncit Intel's settings.
 */

const ASK_DUNCIT_FIELDS = ['default_model', 'evaluator_model', 'transcription_model', 'speech_model'] as const;

interface IntelSections {
  models?: Array<{ id?: string; enabled?: boolean }>;
  media?: { vision_model?: string };
  embeddings?: { model?: string };
}

/** Every model named somewhere, and in how many places. */
export async function pinnedModels(): Promise<Map<string, number>> {
  const [prompts, ask, intel] = await Promise.all([
    AiPromptModel.find({ target_model: { $nin: ['', null] }, archived_at: null }).select('target_model').lean<Array<{ target_model?: string }>>(),
    AskDuncitSettingsModel.findOne({ key: 'default' }).lean(),
    IntelSettingsModel.findOne({ key: 'default' }).lean(),
  ]);
  const sections = (intel?.sections ?? {}) as IntelSections;
  const named = [
    ...prompts.map((p) => p.target_model),
    ...ASK_DUNCIT_FIELDS.map((field) => ask?.[field]),
    ...(ask?.roles ?? []).map((role) => role.model),
    ...(sections.models ?? []).filter((m) => m.enabled).map((m) => m.id),
    sections.media?.vision_model,
    sections.embeddings?.model ?? INTEL_SETTINGS_DEFAULTS.embeddings.model,
  ];
  const counts = new Map<string, number>();
  for (const value of named) {
    const id = value?.trim();
    if (id) counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  return counts;
}

/** The models the product shipped pinned to before the Tech portal had defaults. */
const SHIPPED_PROMPT_PINS = ['gpt-4o', 'gpt-4o-mini'];
const SHIPPED_ASK_DUNCIT: Record<(typeof ASK_DUNCIT_FIELDS)[number], string> = {
  default_model: 'gpt-4o',
  evaluator_model: 'gpt-4o-mini',
  transcription_model: 'gpt-4o-mini-transcribe',
  speech_model: 'gpt-4o-mini-tts',
};
const SHIPPED_INTEL_MODELS = ['gpt-4o', 'gpt-4o-mini'];
const SHIPPED_INTEL_VISION = 'gpt-4o-mini';

async function clearPromptPins(): Promise<void> {
  const rows = await AiPromptModel.find({ kind: 'CODE', target_model: { $in: SHIPPED_PROMPT_PINS } });
  // Saved as documents, not with one update, so each keeps its entry in the prompt's version history.
  await Promise.all(
    rows.map((row) => {
      row.target_model = '';
      return row.save();
    }),
  );
}

async function clearAskDuncitPins(): Promise<void> {
  const doc = await AskDuncitSettingsModel.findOne({ key: 'default' }).lean();
  if (!doc) return;
  const shipped = ASK_DUNCIT_FIELDS.filter((field) => doc[field] === SHIPPED_ASK_DUNCIT[field]);
  if (shipped.length === 0) return;
  await AskDuncitSettingsModel.updateOne({ key: 'default' }, { $set: Object.fromEntries(shipped.map((field) => [field, ''])) });
}

async function clearIntelPins(): Promise<void> {
  const doc = await IntelSettingsModel.findOne({ key: 'default' }).lean();
  if (!doc) return;
  const sections = doc.sections as IntelSections;
  const set: Record<string, unknown> = {};
  const ids = (sections.models ?? []).map((m) => m.id);
  if (ids.length === SHIPPED_INTEL_MODELS.length && SHIPPED_INTEL_MODELS.every((id) => ids.includes(id))) set['sections.models'] = [];
  if (sections.media?.vision_model === SHIPPED_INTEL_VISION) set['sections.media.vision_model'] = '';
  if (Object.keys(set).length) await IntelSettingsModel.updateOne({ key: 'default' }, { $set: set });
}

/**
 * Lets every place still on the model it shipped with follow the Tech portal
 * default instead. Run once (the settings document remembers), so a model an
 * operator picks afterwards — the same one included — stays picked.
 */
export async function clearShippedPins(): Promise<void> {
  await clearPromptPins();
  await clearAskDuncitPins();
  await clearIntelPins();
}
