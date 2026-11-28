import type { ReactNode } from 'react';
import { Box, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { InfoRow, SectionCard } from '@duncit/ui';
import type { BankAccountSummary, BankChangeRecord } from './queries';

const grid = { display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', md: 'repeat(4, 1fr)' } };

/** Holder, masked number, IFSC and bank — the four facts both cards show. */
function AccountFacts({ account, number }: Readonly<{ account: BankAccountSummary; number: string }>) {
  const { t } = useTranslation();
  const notSet = t('hrEmployee.profile.notSet');
  return (
    <Box sx={grid}>
      <InfoRow label={t('hrEmployee.field.accountHolder')} value={account.account_holder_name ?? notSet} />
      <InfoRow label={t('hrEmployee.field.accountNumber')} value={number} />
      <InfoRow label={t('hrEmployee.field.ifsc')} value={account.ifsc ?? notSet} />
      <InfoRow label={t('hrEmployee.field.bankName')} value={account.bank_name ?? notSet} />
    </Box>
  );
}

/** The salary account on my HR record today, masked. */
export function CurrentAccountCard({ account }: Readonly<{ account: BankAccountSummary }>) {
  const { t } = useTranslation();
  return (
    <SectionCard title={t('employeeSelf.bank.currentTitle')}>
      {account.account_number_masked ? (
        <AccountFacts account={account} number={account.account_number_masked} />
      ) : (
        <Typography variant="body2" sx={{ color: 'text.secondary' }} data-testid="bank-no-account">
          {t('employeeSelf.bank.noAccount')}
        </Typography>
      )}
    </SectionCard>
  );
}

/** The change still waiting for HR, with its Withdraw action. */
export function PendingChangeCard({ change, action }: Readonly<{ change: BankChangeRecord; action: ReactNode }>) {
  const { t } = useTranslation();
  return (
    <SectionCard title={t('employeeSelf.bank.pendingTitle')} subtitle={t('employeeSelf.bank.pendingBody')} action={action}>
      <Box data-testid="bank-pending">
        <AccountFacts account={change} number={change.account_number_masked} />
      </Box>
    </SectionCard>
  );
}
