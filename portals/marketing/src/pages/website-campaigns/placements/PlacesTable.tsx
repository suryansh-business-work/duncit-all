import { useMemo } from 'react';
import { Link as RouterLink } from 'react-router';
import { Link, Stack, Typography } from '@mui/material';
import { DuncitTable, EM_DASH, clientTableFetch, type DuncitColumn } from '@duncit/table';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import type { Translate } from '@duncit/shell';
import { COMPONENT_LABEL } from '../../website-experience/copy/component-copy';
import { PLACEMENT_LABEL, wordOf } from '../../website-experience/copy/words';
import { recordPath, WEBSITE_CAMPAIGNS_PATH, WEBSITE_OCCASIONS_PATH } from '../../website-experience/paths';
import type { ActiveItem, PlaceRow } from './active';

const getRowId = (row: PlaceRow) => row.placement;
const pathOf = ({ kind, entity_id }: ActiveItem): string => recordPath(kind === 'CAMPAIGN' ? WEBSITE_CAMPAIGNS_PATH : WEBSITE_OCCASIONS_PATH, entity_id);

const activeWords = (t: Translate, row: PlaceRow): string => row.active.map(({ type }) => wordOf(t, COMPONENT_LABEL, type)).join(', ');

/** What wants the place now, the winner first, each opening its record. */
function ActiveCell({ row, t }: Readonly<{ row: PlaceRow; t: Translate }>) {
  if (row.active.length === 0) return <span>{EM_DASH}</span>;
  return (
    <Stack direction="row" spacing={1} sx={{ alignItems: 'center', height: '100%' }}>
      {row.active.map((item) => (
        <Link key={item.component_id} component={RouterLink} to={pathOf(item)}>
          {wordOf(t, COMPONENT_LABEL, item.type)}
        </Link>
      ))}
      {row.active.length > 1 && (
        <Typography variant="caption" component="span">
          {t('marketing.websiteCampaigns.placement.firstWins')}
        </Typography>
      )}
    </Stack>
  );
}

function columnsOf(t: Translate, formatDateTime: (moment: string) => string): DuncitColumn<PlaceRow>[] {
  return [
    { field: 'placement', headerName: t('marketing.websiteExperience.place'), type: 'text', width: 200, valueGetter: (row) => t(PLACEMENT_LABEL[row.placement]) },
    { field: 'active', headerName: t('marketing.websiteCampaigns.placement.now'), type: 'text', flex: 1, minWidth: 240, sortable: false, valueGetter: (row) => activeWords(t, row), cellRenderer: (row) => <ActiveCell row={row} t={t} /> },
    { field: 'components', headerName: t('marketing.websiteCampaigns.placement.takes'), type: 'text', flex: 1, minWidth: 240, sortable: false, valueGetter: (row) => row.components.map((type) => wordOf(t, COMPONENT_LABEL, type)).join(', ') },
    { field: 'pages', headerName: t('marketing.websiteExperience.pages'), type: 'text', width: 180, sortable: false, valueGetter: (row) => row.pages.join(', ') },
    { field: 'lastSeenAt', headerName: t('marketing.websiteCampaigns.placement.seen'), type: 'text', width: 200, sortable: false, valueGetter: (row) => (row.lastSeenAt ? formatDateTime(row.lastSeenAt) : t('marketing.websiteCampaigns.placement.notSeen')) },
  ];
}

/** The places of one website. */
export default function PlacesTable({ rows }: Readonly<{ rows: readonly PlaceRow[] }>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat({ timeZoneAware: true });
  const columns = useMemo(() => columnsOf(t, formatDateTime), [formatDateTime, t]);
  const fetchRows = useMemo(() => clientTableFetch<PlaceRow>(rows, (row) => `${t(PLACEMENT_LABEL[row.placement])} ${activeWords(t, row)}`, columns), [columns, rows, t]);
  return (
    <DuncitTable<PlaceRow>
      ariaLabel={t('marketing.websiteCampaigns.tab.placements')}
      tableId="website-campaign-placements"
      columns={columns}
      fetchRows={fetchRows}
      getRowId={getRowId}
      emptyText={t('marketing.websiteCampaigns.placement.empty')}
      defaultPageSize={25}
    />
  );
}
