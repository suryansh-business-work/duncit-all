import type { WaAiFilterValues } from '@duncit/forms/schemas';

/** Who to look for, in a sentence — the shared rule from @duncit/forms/schemas. */
export { makeWaAiFilterSchema, type WaAiFilterValues } from '@duncit/forms/schemas';

export const waAiFilterDefaults: WaAiFilterValues = { prompt: '' };
