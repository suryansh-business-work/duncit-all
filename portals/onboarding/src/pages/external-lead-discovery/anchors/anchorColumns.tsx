import HubIcon from '@mui/icons-material/Hub';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import TravelExploreIcon from '@mui/icons-material/TravelExplore';
import { Link } from '@mui/material';
import { dateColumn, rowMenuColumn, type DuncitColumn, type RowMenuItem } from '@duncit/table';
import { OnboardingStatusChip, ResearchStatusChip, type StrategicT } from '@duncit/strategic-network';
import { STRATEGIC_ONBOARDING_STATUS_KEY, STRATEGIC_RESEARCH_STATUS_KEY } from '@duncit/utils';
import type { AnchorRow } from '../queries';

export interface AnchorHandlers {
  onOpen: (id: string) => void;
  onResearch: (rows: AnchorRow[]) => void;
}

const optionsOf = <T extends string>(t: StrategicT, keys: Readonly<Record<T, string>>) => (Object.entries(keys) as Array<[T, string]>).map(([value, key]) => ({ value, label: t(key) }));

const visit = (url: string) => globalThis.open(url, '_blank', 'noopener,noreferrer');

function menuOf(t: StrategicT, row: AnchorRow, { onOpen, onResearch }: AnchorHandlers): RowMenuItem[] {
  const links = [
    { key: 'partner', label: t('strategic.anchor.openPartner'), url: row.partner_url },
    { key: 'crm', label: t('strategic.anchor.openCrm'), url: row.crm_url },
  ].flatMap(({ key, label, url }) => (url ? [{ key, label, icon: <OpenInNewIcon fontSize="small" />, onClick: () => visit(url) }] : []));
  return [
    { key: 'open', label: t('strategic.anchors.open'), icon: <HubIcon fontSize="small" />, onClick: () => onOpen(row.id) },
    { key: 'research', label: t('strategic.anchors.start'), icon: <TravelExploreIcon fontSize="small" />, onClick: () => onResearch([row]) },
    ...links,
  ];
}

/** One partner that can be a centre. Every sort and filter is one strategicAnchorsTable allows. */
export function anchorColumns(t: StrategicT, handlers: AnchorHandlers): DuncitColumn<AnchorRow>[] {
  return [
    {
      field: 'name',
      headerName: t('strategic.anchors.name'),
      type: 'text',
      filterable: false,
      flex: 1,
      minWidth: 200,
      cellRenderer: (row) => (
        <Link component="button" type="button" variant="body2" onClick={() => handlers.onOpen(row.id)} data-testid={`anchor-open-${row.id}`}>
          {row.name}
        </Link>
      ),
    },
    { field: 'city', headerName: t('strategic.anchors.city'), type: 'text', width: 130 },
    { field: 'area', headerName: t('strategic.anchors.area'), type: 'text', sortable: false, width: 150 },
    { field: 'category', headerName: t('strategic.anchors.category'), type: 'text', minWidth: 160 },
    {
      field: 'onboarding_status',
      headerName: t('strategic.anchors.onboarding'),
      type: 'enum',
      options: optionsOf(t, STRATEGIC_ONBOARDING_STATUS_KEY),
      width: 160,
      valueGetter: (row) => t(STRATEGIC_ONBOARDING_STATUS_KEY[row.onboarding_status]),
      cellRenderer: (row) => <OnboardingStatusChip status={row.onboarding_status} />,
    },
    dateColumn<AnchorRow>({ field: 'last_researched_at', headerName: t('strategic.anchors.lastResearched'), hide: false, width: 170 }),
    { field: 'connections', headerName: t('strategic.anchors.connections'), type: 'number', width: 130 },
    {
      field: 'research_status',
      headerName: t('strategic.anchors.research'),
      type: 'enum',
      options: optionsOf(t, STRATEGIC_RESEARCH_STATUS_KEY),
      width: 150,
      valueGetter: (row) => t(STRATEGIC_RESEARCH_STATUS_KEY[row.research_status]),
      cellRenderer: (row) => <ResearchStatusChip status={row.research_status} />,
    },
    rowMenuColumn<AnchorRow>({ ariaLabel: (row) => t('strategic.anchors.menuFor', { vars: { name: row.name } }), items: (row) => menuOf(t, row, handlers) }),
  ];
}
