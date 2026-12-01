import { useMemo } from 'react';
import { useQuery } from '@apollo/client/react';
import { Alert, Skeleton } from '@mui/material';
import type { WebsiteExperienceHealth } from '@duncit/gql-types';
import { DuncitTable, EM_DASH, clientTableFetch, type DuncitColumn } from '@duncit/table';
import { HelpTip, SectionCard } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import type { Translate } from '@duncit/shell';
import { PLACEMENT_LABEL, SITE_LABEL } from '../copy/words';
import { EXPERIENCE_HEALTH, type HealthData } from '../queries';

type Health = WebsiteExperienceHealth;

const NONE: readonly Health[] = [];
const getRowId = (row: Health) => row.site;

/** The places no visitor's page has reported for a week: the website has stopped drawing them, or nobody came. */
const silentPlaces = (row: Health, t: Translate): string =>
  row.slots
    .filter(({ last_seen_at }) => !last_seen_at)
    .map(({ placement }) => t(PLACEMENT_LABEL[placement]))
    .join(', ');

function columnsOf(t: Translate, formatDateTime: (moment: string) => string): DuncitColumn<Health>[] {
  return [
    { field: 'site', headerName: t('marketing.websiteExperience.website'), type: 'text', flex: 1, minWidth: 160, valueGetter: (row) => t(SITE_LABEL[row.site]) },
    { field: 'loads_today', headerName: t('marketing.websiteExperience.health.loads'), type: 'number', width: 150, valueGetter: (row) => row.loads_today },
    { field: 'render_errors_today', headerName: t('marketing.websiteExperience.health.errors'), type: 'number', width: 150, valueGetter: (row) => row.render_errors_today },
    {
      field: 'last_error',
      headerName: t('marketing.websiteExperience.health.lastError'),
      type: 'text',
      flex: 1,
      minWidth: 200,
      valueGetter: (row) => (row.last_error ? t('marketing.websiteExperience.health.errorAt', { vars: { error: row.last_error, time: row.last_error_at ? formatDateTime(row.last_error_at) : EM_DASH } }) : EM_DASH),
    },
    { field: 'slots', headerName: t('marketing.websiteExperience.health.silent'), type: 'text', flex: 1, minWidth: 200, sortable: false, filterable: false, valueGetter: (row) => silentPlaces(row, t) || EM_DASH },
  ];
}

/** Whether the websites ask, answer and draw as they should. */
export default function HealthCard() {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat({ timeZoneAware: true });
  const { data, error } = useQuery<HealthData>(EXPERIENCE_HEALTH, { fetchPolicy: 'cache-and-network' });
  const rows = data?.websiteExperienceHealth ?? NONE;
  const columns = useMemo(() => columnsOf(t, formatDateTime), [formatDateTime, t]);
  const fetchRows = useMemo(() => clientTableFetch<Health>(rows, (row) => t(SITE_LABEL[row.site]), columns), [columns, rows, t]);

  return (
    <SectionCard title={t('marketing.websiteExperience.health.title')} action={<HelpTip title={t('marketing.websiteExperience.health.help')} />}>
      {error && !data && <Alert severity="error">{parseApiError(error)}</Alert>}
      {!data && !error && <Skeleton variant="rectangular" height={120} sx={{ borderRadius: 1 }} data-testid="health-loading" />}
      {data && (
        <DuncitTable<Health>
          ariaLabel={t('marketing.websiteExperience.health.title')}
          tableId="website-experience-health"
          columns={columns}
          fetchRows={fetchRows}
          getRowId={getRowId}
          emptyText={t('marketing.websiteExperience.health.empty')}
        />
      )}
    </SectionCard>
  );
}
