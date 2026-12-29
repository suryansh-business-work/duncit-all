import { Chip, Link } from '@mui/material';
import HubIcon from '@mui/icons-material/Hub';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import { dateColumn, rowMenuColumn, type DuncitColumn, type RowMenuItem } from '@duncit/table';
import { OnboardingStatusChip, ReadinessChip, type StrategicT } from '@duncit/strategic-network';
import { NEARBY_CENTRE_SOURCE_KEY, STRATEGIC_ONBOARDING_STATUS_KEY } from '@duncit/utils';
import type { StrategicNearbyStatus } from '@duncit/gql-types';
import type { NearbyAnchorRow } from './queries';

const STATUS_KEY: Readonly<Record<StrategicNearbyStatus, string>> = {
  NEVER: 'strategic.nearby.anchors.statuses.NEVER',
  READY: 'strategic.nearby.anchors.statuses.READY',
  UNRESOLVED: 'strategic.nearby.anchors.statuses.UNRESOLVED',
};
const STATUS_COLOR = { NEVER: 'default', READY: 'success', UNRESOLVED: 'warning' } as const;

const optionsOf = <T extends string>(t: StrategicT, keys: Readonly<Record<T, string>>) => (Object.entries(keys) as Array<[T, string]>).map(([value, key]) => ({ value, label: t(key) }));

/** The address a list is measured from. A private one has no label, so its source says what it is. */
const centreText = (t: StrategicT, { centre_label, centre_source }: NearbyAnchorRow) => centre_label || (centre_source ? t(NEARBY_CENTRE_SOURCE_KEY[centre_source]) : '');

function menuOf(t: StrategicT, { record }: NearbyAnchorRow, onOpen: (id: string) => void): RowMenuItem[] {
  const links = [
    { key: 'partner', label: t('strategic.anchor.openPartner'), url: record.partner_url },
    { key: 'crm', label: t('strategic.anchor.openCrm'), url: record.crm_url },
  ].flatMap(({ key, label, url }) => (url ? [{ key, label, icon: <OpenInNewIcon fontSize="small" />, onClick: () => globalThis.open(url, '_blank', 'noopener,noreferrer') }] : []));
  return [{ key: 'open', label: t('strategic.nearby.anchors.open'), icon: <HubIcon fontSize="small" />, onClick: () => onOpen(record.id) }, ...links];
}

/** One partner and how its nearby list stands. Every sort and filter is one strategicNearbyAnchorsTable allows. */
export function nearbyAnchorColumns(t: StrategicT, onOpen: (id: string) => void): DuncitColumn<NearbyAnchorRow>[] {
  return [
    {
      field: 'name',
      headerName: t('strategic.anchors.name'),
      type: 'text',
      filterable: false,
      flex: 1,
      minWidth: 200,
      valueGetter: ({ record }) => record.name,
      cellRenderer: ({ record }) => (
        <Link component="button" type="button" variant="body2" onClick={() => onOpen(record.id)} data-testid={`nearby-anchor-${record.id}`}>
          {record.name}
        </Link>
      ),
    },
    // What the list is compared by, so it shows without scrolling sideways.
    {
      field: 'level',
      headerName: t('strategic.nearby.readiness.column'),
      type: 'number',
      width: 220,
      valueGetter: ({ level }) => level ?? '',
      cellRenderer: ({ level }) => (level ? <ReadinessChip level={level} /> : null),
    },
    { field: 'users', headerName: t('strategic.nearby.readiness.usersColumn'), type: 'number', width: 130, valueGetter: ({ users }) => users ?? '' },
    { field: 'city', headerName: t('strategic.anchors.city'), type: 'text', width: 130, valueGetter: ({ record }) => record.city },
    { field: 'area', headerName: t('strategic.anchors.area'), type: 'text', sortable: false, width: 150, valueGetter: ({ record }) => record.area },
    { field: 'category', headerName: t('strategic.anchors.category'), type: 'text', minWidth: 160, valueGetter: ({ record }) => record.category },
    {
      field: 'onboarding_status',
      headerName: t('strategic.anchors.onboarding'),
      type: 'enum',
      options: optionsOf(t, STRATEGIC_ONBOARDING_STATUS_KEY),
      width: 160,
      valueGetter: ({ record }) => t(STRATEGIC_ONBOARDING_STATUS_KEY[record.onboarding_status]),
      cellRenderer: ({ record }) => <OnboardingStatusChip status={record.onboarding_status} />,
    },
    {
      field: 'status',
      headerName: t('strategic.nearby.anchors.status'),
      type: 'enum',
      options: optionsOf(t, STATUS_KEY),
      width: 220,
      valueGetter: ({ status }) => t(STATUS_KEY[status]),
      cellRenderer: ({ status }) => <Chip size="small" color={STATUS_COLOR[status]} label={t(STATUS_KEY[status])} />,
    },
    { field: 'centre_label', headerName: t('strategic.nearby.anchors.centre'), type: 'text', sortable: false, filterable: false, minWidth: 180, valueGetter: (row) => centreText(t, row) },
    {
      field: 'radius_km',
      headerName: t('strategic.nearby.anchors.radius'),
      type: 'number',
      filterable: false,
      width: 110,
      valueGetter: ({ radius_km }) => (radius_km ? t('strategic.units.km', { vars: { km: radius_km } }) : ''),
    },
    { field: 'total', headerName: t('strategic.nearby.anchors.matches'), type: 'number', width: 120 },
    dateColumn<NearbyAnchorRow>({ field: 'refreshed_at', headerName: t('strategic.nearby.anchors.updated'), hide: false, width: 150 }),
    rowMenuColumn<NearbyAnchorRow>({ ariaLabel: ({ record }) => t('strategic.nearby.menuFor', { vars: { name: record.name } }), items: (row) => menuOf(t, row, onOpen) }),
  ];
}
