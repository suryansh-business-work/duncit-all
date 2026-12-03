/** The listing's packaging and MRP rules live in @duncit/forms so the native Brand Studio shares them. */
import type { Translate } from '@duncit/forms/schemas';

export { listingRules, type ListingRuleValues } from '@duncit/forms/schemas';
/** The portal's `t` (rule 38) — every message is a catalogue key. */
export type ListingTranslate = Translate;
