import { useState } from 'react';
import {
  bankAttemptsExhausted,
  bankCheckNoteKey,
  bankSummary,
  bankValuesFrom,
  isBankCheckInProgress,
  submissionErrorMessage,
  type BankInput,
} from '@duncit/verification';
import { Text, XStack } from 'tamagui';

import { InfoRowList, type InfoRowProps } from '@/components/pod-pending/InfoRow';

import type { Verification } from '@/hooks/useVerifications';
import { useTranslation } from '@/hooks/useTranslation';

import { BankAccountForm } from './BankAccountForm';
import { KycPill } from './KycPill';
import { VerificationCard } from './VerificationCard';

interface Props {
  item: Verification;
  busy: boolean;
  onSubmit: (input: BankInput) => Promise<void>;
  /** Asks Razorpay for the answer to a check still in progress; throws on failure. */
  onRefresh: () => Promise<void>;
}

/**
 * Bank account / UPI — confirmed by Razorpay's ₹1 check. The same four moments
 * mWeb's card shows: waiting on the bank (Check status), a name the bank holds
 * differently (the team reviews), confirmed (Change account), failed or new (the form).
 */
export function BankAccountCard({ item, busy, onSubmit, onRefresh }: Readonly<Props>) {
  const { t } = useTranslation();
  const [changing, setChanging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const noteKey = bankCheckNoteKey(item);
  const summary = bankSummary(item);
  const registered = item.bank_check?.registered_name;
  const formOpen = item.status === 'NOT_SUBMITTED' || item.status === 'REJECTED' || changing;

  const attempts = item.bank_attempts_left;
  const facts: InfoRowProps[] = [
    ['verification-bank-summary', 'verification.bankOnFile', summary] as const,
    ['verification-bank-registered-name', 'verification.bankRegisteredName', registered] as const,
    ['verification-bank-attempts', 'verification.bankAttemptsLeft', attempts?.toString()] as const,
  ].flatMap(([testID, labelKey, value]) =>
    value ? [{ testID, value, label: t(labelKey), icon: 'account-balance' as const }] : [],
  );

  const checkStatus = () => {
    setError(null);
    onRefresh().catch((e: unknown) =>
      setError(submissionErrorMessage(e, t('verification.bankFailed'))),
    );
  };

  const submit = async (input: BankInput) => {
    await onSubmit(input);
    setChanging(false);
  };

  return (
    <VerificationCard item={item}>
      {facts.length > 0 ? <InfoRowList split rows={facts} /> : null}
      {noteKey ? (
        <Text role="status" testID="verification-bank-note" fontSize={12} color="$muted">
          {t(noteKey)}
        </Text>
      ) : null}
      {error ? (
        <Text role="alert" testID="verification-bank-refresh-error" fontSize={12} color="$danger">
          {error}
        </Text>
      ) : null}
      {isBankCheckInProgress(item) ? (
        <XStack>
          <KycPill
            testID="verification-bank-check-status"
            cta
            label={t('verification.checkStatus')}
            icon="refresh"
            busy={busy}
            onPress={checkStatus}
          />
        </XStack>
      ) : null}
      {item.status === 'APPROVED' && !changing ? (
        <XStack justifyContent="center">
          <KycPill
            plain
            testID="verification-bank-change"
            label={t('verification.changeAccount')}
            onPress={() => setChanging(true)}
          />
        </XStack>
      ) : null}
      {formOpen ? (
        <BankAccountForm
          defaultValues={bankValuesFrom(item)}
          busy={busy}
          exhausted={bankAttemptsExhausted(item)}
          onSubmit={submit}
          onCancel={changing ? () => setChanging(false) : undefined}
        />
      ) : null}
    </VerificationCard>
  );
}
