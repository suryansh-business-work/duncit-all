import { MenuItem, TextField } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import { waAccountLabel } from '@duncit/utils';
import type { WaAccount } from './waAccounts.gql';

interface Props {
  label: string;
  accounts: readonly WaAccount[];
  /** An account's id; null for the choice `anyLabel` names. */
  value: string | null;
  /** What choosing none means, e.g. "The account that already talks with this person". */
  anyLabel: string;
  onChange: (id: string | null) => void;
}

/** Pick one of the connected accounts. With a single one there is nothing to pick, so nothing is drawn. */
export default function WaAccountSelect({ label, accounts, value, anyLabel, onChange }: Readonly<Props>) {
  const { t } = useTranslation();
  const connected = accounts.filter((account) => account.status === 'CONNECTED');
  if (connected.length < 2) return null;
  return (
    <TextField
      select
      size="small"
      label={label}
      value={value ?? ''}
      onChange={(event) => onChange(event.target.value || null)}
      slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }}
      sx={{ minWidth: 260, maxWidth: '100%' }}
    >
      <MenuItem value="">{anyLabel}</MenuItem>
      {connected.map((account) => (
        <MenuItem key={account.id} value={account.id}>
          {waAccountLabel(account, t('crmWaGen.accounts.unnamed'))}
        </MenuItem>
      ))}
    </TextField>
  );
}
