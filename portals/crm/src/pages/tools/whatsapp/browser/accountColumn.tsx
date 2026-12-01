import type { Translate } from '@duncit/shell';
import { EM_DASH, type DuncitColumn } from '@duncit/table';
import { waAccountLabel } from '@duncit/utils';
import type { WaAccount } from '../../../../components/wa-shared/waAccounts.gql';

/** Which linked accounts a row comes from: by name while an account is linked, by number once it is logged out. */
export function accountColumn<Row extends { accounts: string[] }>(t: Translate, accounts: readonly WaAccount[]): DuncitColumn<Row> {
  const nameOf = (phone: string) => waAccountLabel(accounts.find((account) => account.phone === phone) ?? { phone }, '');
  return {
    field: 'accounts',
    headerName: t('crmWaGen.accounts.column'),
    type: 'text',
    minWidth: 200,
    valueGetter: (row) => row.accounts.map(nameOf).join(', ') || EM_DASH,
  };
}
