import { Link } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { rowMenuColumn, type DuncitColumn, type RowMenuItem } from '@duncit/table';
import {
  STRATEGIC_CRM_STATUS_KEY,
  STRATEGIC_ONBOARDING_STATUS_KEY,
  STRATEGIC_TYPE_KEY,
  STRATEGIC_TYPES,
  strategicCapacityText,
  strategicDistanceText,
  strategicPlaceText,
  strategicPriceLines,
  strategicRouteText,
} from '@duncit/utils';
import type { Translate } from '../i18n';
import { CrmStatusChip, OnboardingStatusChip, ScoreChip, TypeChip } from '../StrategicChips';
import type { Result } from '../types';

export interface ResultHandlers {
  onSelect: (id: string) => void;
  onContact: (id: string) => void;
  onScores: (id: string) => void;
  menu: (row: Result) => RowMenuItem[];
}

const optionsOf = <T extends string>(t: Translate, keys: Readonly<Record<T, string>>, values: readonly T[]) => values.map((value) => ({ value, label: t(keys[value]) }));

const sizeText = (t: Translate, row: Result): string =>
  typeof row.member_count === 'number' ? t('strategic.results.members', { vars: { count: row.member_count } }) : strategicCapacityText(t, row.capacity);

/** CRM status, with the lead one click away once there is one. */
function CrmCell({ row }: Readonly<{ row: Result }>) {
  const chip = <CrmStatusChip status={row.entity.crm_status} />;
  return row.entity.crm_url ? (
    <Link href={row.entity.crm_url} target="_blank" rel="noopener noreferrer">
      {chip}
    </Link>
  ) : (
    chip
  );
}

/** What is known of a partner: every sort and filter here is one strategicResultsTable allows. */
export function resultColumns(t: Translate, handlers: ResultHandlers): DuncitColumn<Result>[] {
  return [
    {
      field: 'name',
      headerName: t('strategic.results.name'),
      type: 'text',
      filterable: false,
      minWidth: 200,
      flex: 1,
      valueGetter: (row) => row.entity.name,
      cellRenderer: (row) => (
        <Link component="button" type="button" variant="body2" onClick={() => handlers.onSelect(row.entity.id)} data-testid={`strategic-row-${row.entity.id}`}>
          {row.entity.name}
        </Link>
      ),
    },
    {
      field: 'entity_type',
      headerName: t('strategic.results.type'),
      type: 'enum',
      options: optionsOf(t, STRATEGIC_TYPE_KEY, STRATEGIC_TYPES),
      width: 130,
      valueGetter: (row) => t(STRATEGIC_TYPE_KEY[row.entity.entity_type]),
      cellRenderer: (row) => <TypeChip type={row.entity.entity_type} />,
    },
    { field: 'category', headerName: t('strategic.results.category'), type: 'text', minWidth: 150, valueGetter: (row) => row.entity.category },
    { field: 'distance_km', headerName: t('strategic.results.distance'), type: 'number', width: 170, valueGetter: (row) => strategicDistanceText(t, row.distance_km, row.distance_approximate) },
    { field: 'driving_minutes', headerName: t('strategic.results.travel'), type: 'number', width: 170, valueGetter: (row) => strategicRouteText(t, row.driving) },
    { field: 'city', headerName: t('strategic.results.location'), type: 'text', minWidth: 170, valueGetter: (row) => strategicPlaceText(row.entity) },
    { field: 'past_events', headerName: t('strategic.results.events'), type: 'number', sortable: false, filterable: false, width: 120, valueGetter: (row) => row.past_events },
    {
      field: 'pricing',
      headerName: t('strategic.results.pricing'),
      type: 'text',
      sortable: false,
      filterable: false,
      minWidth: 180,
      valueGetter: (row) => strategicPriceLines(t, row.pricing).join(', ') || t('strategic.notKnown'),
    },
    { field: 'capacity', headerName: t('strategic.results.capacity'), type: 'text', sortable: false, filterable: false, width: 140, valueGetter: (row) => sizeText(t, row) },
    {
      field: 'quality_score',
      headerName: t('strategic.results.quality'),
      type: 'number',
      width: 120,
      valueGetter: (row) => row.entity.quality_score,
      cellRenderer: (row) => <ScoreChip score={row.entity.quality_score} />,
    },
    {
      field: 'compatibility_score',
      headerName: t('strategic.results.compatibility'),
      type: 'number',
      width: 140,
      valueGetter: (row) => row.compatibility?.score,
      cellRenderer: (row) => <ScoreChip score={row.compatibility?.score} />,
    },
    {
      field: 'contact',
      headerName: t('strategic.results.contact'),
      type: 'text',
      sortable: false,
      filterable: false,
      width: 140,
      cellRenderer: (row) => (
        <DuncitButton size="small" onClick={() => handlers.onContact(row.entity.id)} data-testid={`strategic-contact-${row.entity.id}`}>
          {t('strategic.results.viewContact')}
        </DuncitButton>
      ),
    },
    {
      field: 'crm_status',
      headerName: t('strategic.results.crmStatus'),
      type: 'enum',
      options: optionsOf(t, STRATEGIC_CRM_STATUS_KEY, ['NEW', 'EXISTING', 'ONBOARDED', 'PENDING']),
      width: 170,
      valueGetter: (row) => t(STRATEGIC_CRM_STATUS_KEY[row.entity.crm_status]),
      cellRenderer: (row) => <CrmCell row={row} />,
    },
    {
      field: 'evidence_count',
      headerName: t('strategic.results.evidence'),
      type: 'number',
      sortable: false,
      filterable: false,
      width: 110,
      valueGetter: (row) => row.evidence_count,
      cellRenderer: (row) => (
        <DuncitButton size="small" aria-label={`${t('strategic.results.scores')}: ${row.entity.name}`} onClick={() => handlers.onScores(row.entity.id)} data-testid={`strategic-scores-${row.entity.id}`}>
          {row.evidence_count}
        </DuncitButton>
      ),
    },
    {
      field: 'onboarding_status',
      headerName: t('strategic.results.onboarding'),
      type: 'enum',
      options: optionsOf(t, STRATEGIC_ONBOARDING_STATUS_KEY, ['ONBOARDED', 'IN_PROGRESS', 'NOT_ONBOARDED']),
      width: 150,
      sortable: false,
      valueGetter: (row) => t(STRATEGIC_ONBOARDING_STATUS_KEY[row.entity.onboarding_status]),
      cellRenderer: (row) => <OnboardingStatusChip status={row.entity.onboarding_status} />,
    },
    rowMenuColumn<Result>({ ariaLabel: (row) => t('strategic.results.menuFor', { vars: { name: row.entity.name } }), items: handlers.menu }),
  ];
}
