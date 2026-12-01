import { useState } from 'react';
import { waAccountLabel } from '@duncit/utils';

import type { WaAccount } from '@/features/wa/types';
import { useTranslation } from '@/hooks/useTranslation';
import { haptics } from '@/services/haptics';
import type { WaAccountsState } from './useWaAccounts';

/**
 * Logging an account out: the one that was asked about, and what to say once it is done. Held above
 * the screen's two layouts (with and without the browser), which logging out can switch between.
 */
export function useWaLogout(wa: WaAccountsState) {
  const { t } = useTranslation();
  const [leaving, setLeaving] = useState<WaAccount | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const ask = (account: WaAccount) => {
    setNotice(null);
    setLeaving(account);
  };
  const confirm = async (account: WaAccount, addNext: boolean) => {
    const done = await wa.logout(account.id, addNext);
    setLeaving(null);
    if (!done) return;
    haptics.success();
    const name = waAccountLabel(account, t('crmWaGen.accounts.unnamed'));
    setNotice(t('crmWaGen.accounts.loggedOut', { vars: { account: name } }));
  };
  return { leaving, notice, ask, confirm, close: () => setLeaving(null) };
}

export type WaLogout = ReturnType<typeof useWaLogout>;
