import { Link, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { dateColumn, rowMenuColumn, type DuncitColumn, type RowMenuItem } from '@duncit/table';
import {
  NEARBY_TYPE_KEY,
  NEARBY_TYPES,
  nearbyAddressText,
  nearbyCrmStatus,
  nearbyOwnerText,
  STRATEGIC_ONBOARDING_STATUS_KEY,
  strategicDistanceText,
  strategicRouteText,
} from '@duncit/utils';
import { useTranslation, type Translate } from '../i18n';
import { CrmStageChip, OnboardingStatusChip, ScoreChip, TypeChip } from '../StrategicChips';
import type { NearbyMap, NearbyMatch } from '../types';

export interface NearbyHandlers {
  onSelect: (id: string) => void;
  /** Absent for somebody who may not open contacts. */
  onContact?: (id: string) => void;
  menu: (row: NearbyMatch) => RowMenuItem[];
}

/** The lead's stage as it is in the CRM now, one click from the lead, with who is on it. */
export function CrmCell({ row }: Readonly<{ row: NearbyMatch }>) {
  const { t } = useTranslation();
  const chip = <CrmStageChip {...nearbyCrmStatus(t, row)} />;
  const owner = nearbyOwnerText(t, row);
  return (
    <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
      {row.crm_url ? (
        <Link href={row.crm_url} target="_blank" rel="noopener noreferrer">
          {chip}
        </Link>
      ) : (
        chip
      )}
      {owner ? <Typography variant="caption">{owner}</Typography> : null}
    </Stack>
  );
}

const asOptions = (values: readonly string[]) => values.map((value) => ({ value, label: value }));

/** Who is nearby: every sort and filter here is one strategicNearbyMatchesTable allows. */
export function nearbyColumns(t: Translate, { crm_statuses, categories }: Pick<NearbyMap, 'crm_statuses' | 'categories'>, handlers: NearbyHandlers): DuncitColumn<NearbyMatch>[] {
  const { onSelect, onContact, menu } = handlers;
  const contact: DuncitColumn<NearbyMatch>[] = onContact
    ? [
        {
          field: 'has_contact',
          headerName: t('strategic.results.contact'),
          type: 'boolean',
          sortable: false,
          width: 140,
          cellRenderer: (row) =>
            row.has_contact ? (
              <DuncitButton size="small" onClick={() => onContact(row.record_id)} data-testid={`nearby-contact-${row.record_id}`}>
                {t('strategic.results.viewContact')}
              </DuncitButton>
            ) : (
              t('strategic.notKnown')
            ),
        },
      ]
    : [];
  return [
    {
      field: 'name',
      headerName: t('strategic.results.name'),
      type: 'text',
      filterable: false,
      minWidth: 200,
      flex: 1,
      cellRenderer: (row) => (
        <Link component="button" type="button" variant="body2" onClick={() => onSelect(row.record_id)} data-testid={`nearby-row-${row.record_id}`}>
          {row.name}
        </Link>
      ),
    },
    {
      field: 'entity_type',
      headerName: t('strategic.results.type'),
      type: 'enum',
      options: NEARBY_TYPES.map((value) => ({ value, label: t(NEARBY_TYPE_KEY[value]) })),
      width: 130,
      valueGetter: (row) => t(NEARBY_TYPE_KEY[row.entity_type]),
      cellRenderer: (row) => <TypeChip type={row.entity_type} />,
    },
    { field: 'distance_km', headerName: t('strategic.nearby.columns.distance'), type: 'number', width: 170, valueGetter: (row) => strategicDistanceText(t, row.distance_km, row.distance_approximate) },
    {
      field: 'crm_status',
      headerName: t('strategic.nearby.columns.crmStatus'),
      type: 'enum',
      options: asOptions(crm_statuses),
      minWidth: 240,
      valueGetter: (row) => nearbyCrmStatus(t, row).label,
      cellRenderer: (row) => <CrmCell row={row} />,
    },
    {
      field: 'in_progress',
      headerName: t('strategic.nearby.columns.inProgress'),
      type: 'boolean',
      sortable: false,
      width: 150,
      valueGetter: (row) => t(row.in_progress ? 'strategic.nearby.yes' : 'strategic.nearby.no'),
    },
    ...contact,
    { field: 'category', headerName: t('strategic.results.category'), type: 'enum', options: asOptions(categories), minWidth: 150 },
    { field: 'quality_score', headerName: t('strategic.nearby.columns.quality'), type: 'number', width: 130, cellRenderer: (row) => <ScoreChip score={row.quality_score} /> },
    { field: 'compatibility_score', headerName: t('strategic.nearby.columns.compatibility'), type: 'number', width: 170, cellRenderer: (row) => <ScoreChip score={row.compatibility_score} /> },
    {
      field: 'onboarding_status',
      headerName: t('strategic.anchors.onboarding'),
      type: 'enum',
      options: (['ONBOARDED', 'IN_PROGRESS', 'NOT_ONBOARDED'] as const).map((value) => ({ value, label: t(STRATEGIC_ONBOARDING_STATUS_KEY[value]) })),
      width: 160,
      valueGetter: (row) => t(STRATEGIC_ONBOARDING_STATUS_KEY[row.onboarding_status]),
      cellRenderer: (row) => <OnboardingStatusChip status={row.onboarding_status} />,
    },
    { field: 'city', headerName: t('strategic.nearby.columns.address'), type: 'text', minWidth: 220, valueGetter: (row) => nearbyAddressText(t, row) },
    { field: 'driving_minutes', headerName: t('strategic.nearby.columns.driving'), type: 'number', filterable: false, width: 170, valueGetter: (row) => strategicRouteText(t, row.driving) },
    { field: 'assigned_to', headerName: t('strategic.nearby.columns.owner'), type: 'text', sortable: false, hide: true, width: 160 },
    dateColumn<NearbyMatch>({ field: 'last_activity_at', headerName: t('strategic.nearby.columns.lastActivity'), filterable: false, width: 170 }),
    rowMenuColumn<NearbyMatch>({ ariaLabel: (row) => t('strategic.nearby.menuFor', { vars: { name: row.name } }), items: menu }),
  ];
}
