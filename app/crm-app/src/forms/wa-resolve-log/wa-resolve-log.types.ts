import type { WaResolveLogValues } from '@duncit/forms/schemas';

/** The note of a handled gateway log — the shared rule from @duncit/forms/schemas. */
export { makeWaResolveLogSchema, type WaResolveLogValues } from '@duncit/forms/schemas';

export const waResolveLogDefaults: WaResolveLogValues = { note: '' };
