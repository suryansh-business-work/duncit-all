import { makeVenueRegistrationSchema } from '@duncit/forms/schemas';
import { fallbackT, type Translate } from '../fallback';

export { categoryLimitMessage, SECTION_FIELDS, type VenueSchemaScope } from '@duncit/forms/schemas';

type Limits = Parameters<typeof makeVenueRegistrationSchema> extends [unknown, ...infer Rest] ? Rest : never;

/** The shared rules, speaking the shipped English when no reader's `t` is handed in. */
export const registerVenueSchema = (t: Translate = fallbackT, ...limits: Limits) => makeVenueRegistrationSchema(t, ...limits);
