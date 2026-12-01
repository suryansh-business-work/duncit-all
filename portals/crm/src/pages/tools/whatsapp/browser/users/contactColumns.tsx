import { dateColumn, EM_DASH, type DuncitColumn } from '@duncit/table';
import type { Translate } from '@duncit/shell';
import { waGroupLabel, waPhoneLabel } from '@duncit/utils';
import type { WaAccount } from '../../../../../components/wa-shared/waAccounts.gql';
import { accountColumn } from '../accountColumn';
import type { ContactRow, Facet } from '../browser.gql';
import { DuncitCell, LastMessageCell, LeadCell, NameCell, RefChips, YesNoCell } from './contactCells';

type Column = DuncitColumn<ContactRow>;

/** A yes or no fact; `sortable: false` for the ones the server cannot sort by. */
const flag = (
  field: 'is_business' | 'is_my_contact' | 'is_blocked' | 'number_hidden',
  headerName: string,
  options: { sortable?: boolean; hide?: boolean } = {},
): Column => ({
  field,
  headerName,
  type: 'boolean',
  width: 130,
  ...options,
  cellRenderer: (row) => <YesNoCell yes={row[field]} />,
});

const count = (field: 'groups_count' | 'admin_of' | 'messages_count', headerName: string): Column => ({
  field,
  headerName,
  type: 'number',
  width: 120,
});

/** The people table's columns; the field names are the server's own sort and filter keys. */
export function buildContactColumns(t: Translate, countries: readonly Facet[], accounts: readonly WaAccount[]): Column[] {
  return [
    {
      field: 'display_name',
      headerName: t('crmWaGen.users.colName'),
      type: 'text',
      flex: 1,
      minWidth: 200,
      cellRenderer: (row) => <NameCell row={row} />,
    },
    {
      field: 'phone',
      headerName: t('crmWaGen.users.colPhone'),
      type: 'text',
      minWidth: 170,
      valueGetter: (row) => waPhoneLabel(row.phone, t('crmWa.common.hiddenNumber')),
    },
    {
      field: 'country',
      headerName: t('crmWaGen.users.colCountry'),
      type: 'enum',
      width: 120,
      options: countries.map((item) => ({ value: item.value, label: item.label || item.value })),
      valueGetter: (row) => row.country || EM_DASH,
    },
    {
      field: 'groups',
      headerName: t('crmWaGen.users.colGroups'),
      type: 'text',
      minWidth: 240,
      cellRenderer: (row) => <RefChips refs={row.groups} />,
      valueGetter: (row) => row.groups.map((item) => waGroupLabel(item, t)).join(', '),
    },
    {
      field: 'communities',
      headerName: t('crmWaGen.users.colCommunities'),
      type: 'text',
      minWidth: 180,
      cellRenderer: (row) => <RefChips refs={row.communities} />,
      valueGetter: (row) => row.communities.map((item) => item.name || item.jid).join(', '),
    },
    accountColumn<ContactRow>(t, accounts),
    {
      field: 'is_lead',
      headerName: t('crmWaGen.users.colLead'),
      type: 'boolean',
      width: 140,
      cellRenderer: (row) => <LeadCell row={row} />,
    },
    {
      field: 'is_duncit_user',
      headerName: t('crmWaGen.users.colDuncit'),
      type: 'boolean',
      minWidth: 180,
      cellRenderer: (row) => <DuncitCell row={row} />,
    },
    count('groups_count', t('crmWaGen.users.colGroupsCount')),
    count('admin_of', t('crmWaGen.users.colAdminOf')),
    count('messages_count', t('crmWaGen.users.colMessages')),
    {
      field: 'last_message_at',
      headerName: t('crmWaGen.users.colLastMessage'),
      type: 'date',
      minWidth: 220,
      cellRenderer: (row) => <LastMessageCell row={row} />,
    },
    {
      field: 'last_message_text',
      headerName: t('crmWaGen.users.colLastText'),
      type: 'text',
      sortable: false,
      hide: true,
      minWidth: 220,
      valueGetter: (row) => row.last_message_text || EM_DASH,
    },
    flag('is_business', t('crmWaGen.users.colBusiness')),
    flag('is_my_contact', t('crmWaGen.users.colSaved'), { sortable: false }),
    flag('is_blocked', t('crmWaGen.users.colBlocked'), { sortable: false }),
    flag('number_hidden', t('crmWaGen.users.colHidden'), { sortable: false, hide: true }),
    dateColumn<ContactRow>({ field: 'extracted_at', headerName: t('crmWaGen.users.colExtracted'), hide: false, width: 150 }),
  ];
}
