import type { DuncitColumn } from '@duncit/table';
import { mailCategoryCopy, type Translator } from '@duncit/app-settings';
import { changeColumns, renderPerson } from '../change-columns';
import { MAIL_TRIGGERS } from '../labels';
import type { MailPreferenceLogRow } from '../queries';

/**
 * The columns for the per-user change log.
 *
 * `t` is passed in rather than read from a hook: this is a plain function the
 * page memoises, and the category names it renders are the SAME sentences mWeb
 * and the native app show on Mail Preference (one bundle, three surfaces).
 */
export function getMailPreferenceLogColumns(
  t: Translator['t'],
  categories: string[],
): DuncitColumn<MailPreferenceLogRow>[] {
  const label = (category: string) => mailCategoryCopy(t, category).label;
  return [
    {
      field: 'email',
      headerName: t('mailPreference.analytics.columnPerson'),
      type: 'text',
      flex: 1,
      minWidth: 220,
      cellRenderer: (row) => renderPerson(row.user_name, row.email),
      valueGetter: (row) => row.user_name || row.email,
    },
    {
      field: 'category',
      headerName: t('mailPreference.analytics.columnCategory'),
      minWidth: 160,
      type: 'enum',
      options: categories.map((category) => ({ value: category, label: label(category) })),
      valueGetter: (row) => label(row.category),
    },
    ...changeColumns<MailPreferenceLogRow>(t, MAIL_TRIGGERS),
  ];
}
