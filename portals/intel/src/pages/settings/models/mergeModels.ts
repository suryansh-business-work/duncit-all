import type { ModelView } from '@duncit/shell';
import type { ModelOption } from '../settings.types';

/** Intel's own models: the Tech portal's switches cover OpenAI only. */
const isGemini = (id: string): boolean => id.startsWith('gemini-');

/**
 * What the settings show: every model the Tech portal switched on, with what
 * Intel saved for it, plus Intel's own Gemini models. A saved OpenAI model that
 * is no longer switched on is dropped, so saving never brings it back. With no
 * list to merge (it could not be read) the saved models are shown as they are.
 */
export function mergeModels(saved: readonly ModelOption[], offered: readonly Pick<ModelView, 'id'>[]): ModelOption[] {
  if (offered.length === 0) return [...saved];
  const byId = new Map(saved.map((m) => [m.id, m]));
  return [...offered.map(({ id }) => byId.get(id) ?? { id, label: id, enabled: true, is_default: false }), ...saved.filter((m) => isGemini(m.id))];
}
