import type { WebsiteCampaign } from '@duncit/gql-types';
import type { DuncitColumn } from '@duncit/table';
import { optionsOf } from '../../website-experience/copy/words';
import { componentsColumn, nameAndStatus, priorityAndUpdated, sitesColumn, type ColumnContext } from '../../website-experience/list/record-columns';
import { COMPONENT_TYPES, OBJECTIVES, OBJECTIVE_LABEL } from '../copy';

type Row = WebsiteCampaign;

/** Every website campaign: what it is for, where it runs, what it shows and when. */
export function campaignColumns(context: ColumnContext): DuncitColumn<Row>[] {
  const { t, formatDateTime } = context;
  const when = (moment: string | null | undefined, empty: string) => (moment ? formatDateTime(moment) : empty);
  return [
    ...nameAndStatus<Row>(context),
    { field: 'objective', headerName: t('marketing.websiteCampaigns.form.objective'), type: 'enum', options: optionsOf(OBJECTIVES, OBJECTIVE_LABEL, t), width: 190, valueGetter: (row) => t(OBJECTIVE_LABEL[row.objective]) },
    sitesColumn<Row>(context),
    componentsColumn<Row>(t, COMPONENT_TYPES),
    { field: 'starts_at', headerName: t('marketing.websiteExperience.startsAt'), type: 'date', width: 180, sortable: false, valueGetter: (row) => when(row.starts_at, t('marketing.websiteCampaigns.form.startsOnPublish')) },
    { field: 'ends_at', headerName: t('marketing.websiteExperience.endsAt'), type: 'date', width: 180, sortable: false, filterable: false, valueGetter: (row) => when(row.ends_at, t('marketing.websiteCampaigns.form.runsOn')) },
    ...priorityAndUpdated<Row>(context),
  ];
}
