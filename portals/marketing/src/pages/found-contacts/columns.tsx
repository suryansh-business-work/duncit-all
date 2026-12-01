import { dateColumn, EM_DASH, type DuncitColumn } from '@duncit/table';
import type { Translator } from '@duncit/app-settings';
import FoundChips, { FoundChip } from './FoundChips';
import { foundKindLabel, foundSourceLabel, foundValue, foundViaLabel } from './labels';
import { FOUND_KINDS, FOUND_SOURCES, FOUND_VIA, type FoundContact } from './types';

type T = Translator['t'];

/** On a members table: what the mapping found for each of them. */
export const foundColumn = <Row extends { found_contacts?: FoundContact[] | null }>(t: T): DuncitColumn<Row> => ({
  field: 'found_contacts',
  headerName: t('marketing.foundContacts.column'),
  type: 'text',
  sortable: false,
  filterable: false,
  minWidth: 240,
  cellRenderer: (row) => <FoundChips contacts={row.found_contacts} />,
  valueGetter: (row) => (row.found_contacts ?? []).map((contact) => foundValue(t, contact)).join(', '),
});

/** Every contact found for a list, one to a row. */
export function getFoundColumns(t: T, formatDate: (date: Date) => string): DuncitColumn<FoundContact>[] {
  return [
    { field: 'name', headerName: t('marketing.foundContacts.person'), type: 'text', flex: 1, minWidth: 180, valueGetter: (row) => row.name || EM_DASH },
    {
      field: 'found',
      headerName: t('marketing.foundContacts.whatFound'),
      type: 'enum',
      options: FOUND_KINDS.map((value) => ({ value, label: foundKindLabel(t, value) })),
      minWidth: 160,
      valueGetter: (row) => foundKindLabel(t, row.found),
    },
    {
      field: 'value',
      headerName: t('marketing.foundContacts.contact'),
      type: 'text',
      sortable: false,
      filterable: false,
      minWidth: 220,
      cellRenderer: (row) => <FoundChip contact={row} />,
      valueGetter: (row) => foundValue(t, row),
    },
    {
      field: 'via',
      headerName: t('marketing.foundContacts.matchedOn'),
      type: 'enum',
      options: FOUND_VIA.map((value) => ({ value, label: foundViaLabel(t, value) })),
      minWidth: 150,
      valueGetter: (row) => foundViaLabel(t, row.via),
    },
    {
      field: 'source',
      headerName: t('marketing.foundContacts.foundIn'),
      type: 'enum',
      options: FOUND_SOURCES.map((value) => ({ value, label: foundSourceLabel(t, value) })),
      minWidth: 200,
      valueGetter: (row) => [foundSourceLabel(t, row.source), row.source_name].filter(Boolean).join(': '),
    },
    dateColumn<FoundContact>({ field: 'found_at', headerName: t('marketing.foundContacts.foundOn'), hide: false, width: 170, formatDate }),
  ];
}
