import type { WebsiteOccasion, WebsiteOccasionType } from '@duncit/gql-types';
import { EM_DASH, type DuncitColumn } from '@duncit/table';
import { componentsColumn, nameAndStatus, priorityAndUpdated, sitesColumn, type ColumnContext } from '../../website-experience/list/record-columns';
import { COMPONENT_TYPES, RECURRENCE_LABEL } from '../copy';

type Row = WebsiteOccasion;

/** Every website occasion: what it is, where it shows, and the window showing now or next. */
export const occasionColumns =
  (types: readonly WebsiteOccasionType[]) =>
  (context: ColumnContext): DuncitColumn<Row>[] => {
    const { t, formatDateTime } = context;
    const typeName = (key: string) => types.find((type) => type.key === key)?.name ?? key;
    const windowText = ({ current_window: current }: Row) => (current ? t('marketing.websiteExperience.range', { vars: { from: formatDateTime(current.starts_at), to: formatDateTime(current.ends_at) } }) : EM_DASH);
    return [
      ...nameAndStatus<Row>(context),
      { field: 'occasion_type', headerName: t('marketing.websiteOccasions.form.type'), type: 'enum', options: types.map(({ key, name }) => ({ value: key, label: name })), width: 190, valueGetter: (row) => typeName(row.occasion_type) },
      sitesColumn<Row>(context),
      componentsColumn<Row>(t, COMPONENT_TYPES),
      { field: 'current_window', headerName: t('marketing.websiteOccasions.currentWindow'), type: 'text', width: 320, sortable: false, filterable: false, valueGetter: windowText },
      { field: 'recurrence', headerName: t('marketing.websiteOccasions.recurrence.label'), type: 'text', width: 160, sortable: false, filterable: false, valueGetter: (row) => t(RECURRENCE_LABEL[row.recurrence]) },
      ...priorityAndUpdated<Row>(context),
    ];
  };
