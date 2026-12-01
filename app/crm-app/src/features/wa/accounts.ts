import { waAccountLabel } from '@duncit/utils';

import type { WaAccount } from './types';

/** Which linked accounts a row comes from: by name while an account is linked, by number once it is logged out. */
export const accountNames = (phones: readonly string[], accounts: readonly WaAccount[]): string =>
  phones
    .map((phone) =>
      waAccountLabel(accounts.find((account) => account.phone === phone) ?? { phone }, ''),
    )
    .join(', ');

/** Which of several accounts a message is on, in words; nothing to tell while there is one. */
export function messageAccount(
  phone: string | null | undefined,
  accounts: readonly WaAccount[],
): string | null {
  if (!phone || accounts.filter((account) => account.is_linked).length < 2) return null;
  return accountNames([phone], accounts);
}
