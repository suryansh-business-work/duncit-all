import { MenuItem, TextField } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import { waAccountOptions } from '@duncit/utils';
import type { WaAccount } from '../../../../components/wa-shared/waAccounts.gql';
import type { Facet } from './browser.gql';

interface Props {
  accounts: readonly WaAccount[];
  /** Every account something was extracted from, with how many people it knows. */
  facets: readonly Facet[];
  /** The number of the account shown; '' for all of them. */
  value: string;
  onChange: (phone: string) => void;
}

/** Show the people, groups and communities of every account, or of one. */
export default function AccountFilter({ accounts, facets, value, onChange }: Readonly<Props>) {
  const { t } = useTranslation();
  const options = waAccountOptions(accounts, facets);
  if (options.length === 0) return null;
  return (
    <TextField
      select
      size="small"
      label={t('crmWaGen.accounts.filter')}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }}
      sx={{ minWidth: 240, maxWidth: '100%' }}
    >
      <MenuItem value="">{t('crmWaGen.accounts.filterAll')}</MenuItem>
      {options.map((option) => (
        <MenuItem key={option.value} value={option.value}>
          {option.count === null ? option.label : t('crmWaGen.accounts.filterOption', { vars: { account: option.label, count: option.count } })}
        </MenuItem>
      ))}
    </TextField>
  );
}
