import { z } from 'zod';

import type { Translate } from './translate';

/** "Select rows From to To" of a table's current view — the portals and the Duncit CRM app share it. */

/** A row number typed into a text field. */
const rowNumber = (t: Translate) =>
  z
    .string()
    .trim()
    .refine((value) => Number.isInteger(Number(value)) && Number(value) >= 1, t('shell.rowRange.whole'));

/** Both rows inside a view of `total` rows, the last not before the first. */
export const makeRowRangeSchema = (t: Translate, total: number) =>
  z.object({ from: rowNumber(t), to: rowNumber(t) }).superRefine((values, ctx) => {
    const issue = (path: 'from' | 'to', message: string) => ctx.addIssue({ code: 'custom', path: [path], message });
    const from = Number(values.from);
    const to = Number(values.to);
    if (from > total) issue('from', t('shell.rowRange.past', { vars: { last: total } }));
    if (to > total) issue('to', t('shell.rowRange.past', { vars: { last: total } }));
    else if (to < from) issue('to', t('shell.rowRange.order'));
  });
export type RowRangeValues = z.infer<ReturnType<typeof makeRowRangeSchema>>;
export const rowRangeDefaults: RowRangeValues = { from: '', to: '' };
export const toRowRange = (values: RowRangeValues) => ({ from: Number(values.from), to: Number(values.to) });
