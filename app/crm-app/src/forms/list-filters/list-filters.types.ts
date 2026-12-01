import { z } from 'zod';
import {
  tableDraftToFilter,
  tableFilterToDraft,
  type TableFilterDraft,
  type TableFilterValue,
} from '@duncit/utils';

import type { ListField } from '@/components/list-controls/listFields';
import type { Translate } from '@/i18n/fallback';

/** The sheet's fields: one draft per filterable column, in the columns' order. */
export interface ListFiltersValues {
  drafts: TableFilterDraft[];
}

const draftSchema = z.object({
  op: z.enum(['eq', 'ne', 'in', 'contains', 'gte', 'lte', 'between', 'is_true', 'is_false']),
  value: z.string(),
  valueTo: z.string(),
  from: z.date().nullable(),
  to: z.date().nullable(),
  bool: z.enum(['', 'true', 'false']),
  selected: z.array(z.string()),
});

const isBlank = (text: string) => text.trim() === '';
const isNumber = (text: string) => isBlank(text) || !Number.isNaN(Number(text));

/** What is wrong with a number column's draft: which box, and which message. */
function numberIssue(draft: TableFilterDraft): { box: 'value' | 'valueTo'; order: boolean } | null {
  if (!isNumber(draft.value)) return { box: 'value', order: false };
  if (draft.op !== 'between') return null;
  if (!isNumber(draft.valueTo)) return { box: 'valueTo', order: false };
  const bothSet = !isBlank(draft.value) && !isBlank(draft.valueTo);
  return bothSet && Number(draft.value) > Number(draft.valueTo)
    ? { box: 'valueTo', order: true }
    : null;
}

const datesReversed = (draft: TableFilterDraft) =>
  draft.from !== null && draft.to !== null && draft.from > draft.to;

/** A number filter takes a number, and every range the right way round. */
export const makeListFiltersSchema = (fields: readonly ListField[], t: Translate) =>
  z.object({ drafts: z.array(draftSchema) }).superRefine((values, ctx) => {
    values.drafts.forEach((draft, index) => {
      const type = fields[index]?.type;
      const issue = type === 'number' ? numberIssue(draft) : null;
      if (issue) {
        ctx.addIssue({
          code: 'custom',
          path: ['drafts', index, issue.box],
          message: issue.order
            ? t('crmApp.leadList.rangeOrder')
            : t('crmApp.listControls.numberInvalid'),
        });
      }
      if (type === 'date' && datesReversed(draft)) {
        ctx.addIssue({
          code: 'custom',
          path: ['drafts', index, 'to'],
          message: t('crmApp.leadList.rangeOrder'),
        });
      }
    });
  });

/** The sheet opened on the filters in force. */
export const toListFiltersValues = (
  fields: readonly ListField[],
  filters: readonly TableFilterValue[],
): ListFiltersValues => ({
  drafts: fields.map((field) =>
    tableFilterToDraft(
      field.type,
      filters.find((filter) => filter.field === field.field),
    ),
  ),
});

/** Only the columns with something set. */
export const fromListFiltersValues = (
  fields: readonly ListField[],
  values: ListFiltersValues,
): TableFilterValue[] =>
  fields.flatMap((field, index) => {
    const draft = values.drafts[index];
    const filter = draft ? tableDraftToFilter(field.field, field.type, draft) : null;
    return filter ? [filter] : [];
  });
