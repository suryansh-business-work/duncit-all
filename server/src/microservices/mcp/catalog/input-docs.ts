import { WEBSITE_EXPERIENCE_INPUT_DOCS } from './docs/website-experience.docs';

/**
 * What the inputs many tools share mean, used where the GraphQL schema leaves a
 * field undescribed. Every table tool takes the same `query`, so it is described
 * once here rather than in hundreds of places.
 */

export interface InputDoc {
  /** The input itself. */
  text?: string;
  /** Its fields. */
  fields: Readonly<Record<string, string>>;
}

export const INPUT_DOCS: ReadonlyMap<string, InputDoc> = new Map<string, InputDoc>([
  [
    'TableQueryInput',
    {
      text: 'Which rows: a page, a search, a sort and filters. Leave it out for the first 25.',
      fields: {
        search: 'Words to look for.',
        page: 'Which page, from 1. Default 1.',
        page_size: 'Rows a page, 1 to 100. Default 25.',
        sort_by: 'The column to sort by. A column the table cannot sort by is ignored.',
        sort_dir: 'asc or desc.',
        filters: 'Every filter must match. A column the table cannot filter by is ignored.',
      },
    },
  ],
  [
    'TableFilterInput',
    {
      fields: {
        field: 'The column.',
        op: 'eq, ne, contains, gte and lte take value; in takes values; between takes two values; is_true and is_false take neither.',
        value: 'One value, as text. A date is ISO 8601.',
        values: 'Several values, as text: for in, or the two ends for between.',
      },
    },
  ],
  ...WEBSITE_EXPERIENCE_INPUT_DOCS,
]);
