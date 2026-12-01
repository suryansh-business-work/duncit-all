import { waAccountOptions } from '@duncit/utils';

import { OptionPicker } from '@/components/OptionPicker';
import type { WaAccount } from '@/features/wa/types';
import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  accounts: readonly WaAccount[];
  /** Every account something was extracted from, with how many people it knows. */
  facets: readonly { value: string; label: string; count: number }[];
  /** The number of the account shown; '' for all of them. */
  value: string;
  onChange: (phone: string) => void;
}

/** Show the people, groups and communities of every account, or of one — the portal's filter. */
export function AccountFilter({ accounts, facets, value, onChange }: Readonly<Props>) {
  const { t } = useTranslation();
  const options = waAccountOptions(accounts, facets);
  if (options.length === 0) return null;
  return (
    <OptionPicker
      label={t('crmWaGen.accounts.filter')}
      value={value}
      options={[
        { value: '', label: t('crmWaGen.accounts.filterAll') },
        ...options.map((option) => ({
          value: option.value,
          label:
            option.count === null
              ? option.label
              : t('crmWaGen.accounts.filterOption', {
                  vars: { account: option.label, count: option.count },
                }),
        })),
      ]}
      onChange={onChange}
      testID="wa-account-filter"
    />
  );
}
