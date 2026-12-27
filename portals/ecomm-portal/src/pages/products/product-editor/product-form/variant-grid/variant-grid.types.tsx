import { z } from 'zod';
import { makeRules } from '../../../../../lib/rules';
import type { Translate } from '../../../../../lib/translate';
import type { Axis } from './variant-rows';

const names = (t: Translate) => makeRules(t).optionalText(19).refine((value) => !value.includes('/'), t('ecommPortal.productEditor.gridNoSlash'));
const values = (t: Translate) => z.array(z.string().trim().max(28, t('ecommPortal.form.tooLong', { vars: { max: 28 } })).refine((value) => !value.includes('/'), t('ecommPortal.productEditor.gridNoSlash')));

/** What the versions differ by: one thing, or two. */
export const makeVariantGridSchema = (t: Translate) =>
  z
    .object({ first_name: names(t).min(1, t('ecommPortal.form.required')), first_values: values(t).min(1, t('ecommPortal.form.required')), second_name: names(t), second_values: values(t) })
    .refine((v) => v.second_values.length === 0 || v.second_name !== '', { path: ['second_name'], message: t('ecommPortal.form.required') });

export type VariantGridValues = z.infer<ReturnType<typeof makeVariantGridSchema>>;

export const toVariantGridValues = ([first, second]: readonly Axis[], names: { colour: string; size: string }): VariantGridValues => ({
  first_name: first?.name ?? names.colour,
  first_values: first?.values ?? [],
  second_name: second?.name ?? (first ? '' : names.size),
  second_values: second?.values ?? [],
});

/** The differences as filled in; a second one with no values is not one. */
export const toAxes = (v: VariantGridValues): Axis[] => [{ name: v.first_name, values: v.first_values }, ...(v.second_values.length > 0 ? [{ name: v.second_name, values: v.second_values }] : [])];
