import { waAccountLabel } from '@duncit/utils';

import { OptionPicker } from '@/components/OptionPicker';
import type { WaAccount } from '@/features/wa/types';
import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  label: string;
  accounts: readonly WaAccount[];
  /** An account's id; null for the choice `anyLabel` names. */
  value: string | null;
  /** What choosing none means, e.g. "The account that already talks with this person". */
  anyLabel: string;
  onChange: (id: string | null) => void;
  testID: string;
}

/** Pick one of the connected accounts. With a single one there is nothing to pick, so nothing is drawn. */
export function WaAccountSelect({
  label,
  accounts,
  value,
  anyLabel,
  onChange,
  testID,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const connected = accounts.filter((account) => account.status === 'CONNECTED');
  if (connected.length < 2) return null;
  return (
    <OptionPicker
      label={label}
      value={value ?? ''}
      options={[
        { value: '', label: anyLabel },
        ...connected.map((account) => ({
          value: account.id,
          label: waAccountLabel(account, t('crmWaGen.accounts.unnamed')),
        })),
      ]}
      onChange={(id) => onChange(id || null)}
      testID={testID}
    />
  );
}
