import type { FieldPathByValue } from 'react-hook-form';
import type { WaSafetyValues } from '@duncit/forms/schemas';

/** The sending limits — the shared rule from @duncit/forms/schemas. */
export { makeWaSafetySchema, type WaSafetyValues } from '@duncit/forms/schemas';

export type WaSafetyNumberField = FieldPathByValue<WaSafetyValues, number>;
