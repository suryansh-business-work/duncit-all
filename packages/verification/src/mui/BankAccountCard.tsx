import { useContext, useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { Stack, Typography } from '@mui/material';
import RefreshIcon from '@mui/icons-material/Refresh';
import { DuncitButton } from '@duncit/buttons';
import { InfoRow } from '@duncit/ui/info-row';

import { submissionErrorMessage } from '../error-message';
import { bankSummary, bankValuesFrom } from '../kyc.form';
import { bankAttemptsExhausted, bankCheckNoteKey, isBankCheckInProgress } from '../labels';
import type { Verification } from '../types';
import { useTranslation } from './i18n';
import { REFRESH_BANK_VERIFICATION } from './queries';
import { CardSurfaceContext } from './appearance';
import BankAccountForm from './BankAccountForm';
import VerificationCardShell from './VerificationCardShell';

interface Props {
  item: Verification;
  onChanged: () => void;
  onError: (msg: string) => void;
}

/** One fact about the account: a key/value row on the member web, a plain line on a console. */
function BankFact({ label, value, testId }: Readonly<{ label: string; value: string | number; testId: string }>) {
  const calm = useContext(CardSurfaceContext) !== null;
  if (calm) return <InfoRow variant="split" label={label} value={value} testId={testId} sx={{ mt: 1 }} />;
  return (
    <Typography variant="body2" sx={{ mt: 1 }} data-testid={testId}>
      {label}: {value}
    </Typography>
  );
}

/**
 * Bank account / UPI — confirmed by Razorpay's ₹1 check. While the bank is
 * answering the card offers "Check status"; a name the bank holds differently
 * waits for an admin; an approved account can be replaced by a new check.
 */
export default function BankAccountCard({ item, onChanged, onError }: Readonly<Props>) {
  const { t } = useTranslation();
  const [changing, setChanging] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [refresh] = useMutation(REFRESH_BANK_VERIFICATION);
  const noteKey = bankCheckNoteKey(item);
  const summary = bankSummary(item);
  const registered = item.bank_check?.registered_name;
  const inProgress = isBankCheckInProgress(item);
  const formOpen = item.status === 'NOT_SUBMITTED' || item.status === 'REJECTED' || changing;
  // The member web's status card keeps the day's remaining checks in view.
  const calm = useContext(CardSurfaceContext) !== null;

  const checkStatus = async () => {
    setRefreshing(true);
    try {
      await refresh();
      onChanged();
    } catch (e) {
      onError(submissionErrorMessage(e, t('verification.bankFailed')));
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <VerificationCardShell item={item}>
      {summary ? <BankFact label={t('verification.bankOnFile')} value={summary} testId="verification-bank-summary" /> : null}
      {registered ? (
        <BankFact label={t('verification.bankRegisteredName')} value={registered} testId="verification-bank-registered-name" />
      ) : null}
      {noteKey ? (
        <Typography variant="caption" role="status" sx={{ color: 'text.secondary', display: 'block', mt: 0.5 }} data-testid="verification-bank-note">
          {t(noteKey)}
        </Typography>
      ) : null}
      {typeof item.bank_attempts_left === 'number' && (formOpen || calm) ? (
        <BankFact label={t('verification.bankAttemptsLeft')} value={item.bank_attempts_left} testId="verification-bank-attempts" />
      ) : null}
      {inProgress ? (
        <DuncitButton
          variant="contained"
          fullWidth
          startIcon={<RefreshIcon />}
          disabled={refreshing}
          onClick={() => checkStatus().catch(() => undefined)}
          data-testid="verification-bank-check-status"
          sx={{ borderRadius: 999, fontWeight: 700, mt: 1 }}
        >
          {t('verification.checkStatus')}
        </DuncitButton>
      ) : null}
      {item.status === 'APPROVED' && !changing ? (
        <Stack direction="row" sx={{ mt: 1, justifyContent: calm ? 'center' : 'flex-start' }}>
          <DuncitButton size="small" variant="text" onClick={() => setChanging(true)} data-testid="verification-bank-change">
            {t('verification.changeAccount')}
          </DuncitButton>
        </Stack>
      ) : null}
      {formOpen ? (
        <BankAccountForm
          defaultValues={bankValuesFrom(item)}
          exhausted={bankAttemptsExhausted(item)}
          onChanged={() => {
            setChanging(false);
            onChanged();
          }}
          onError={onError}
          onCancel={changing ? () => setChanging(false) : undefined}
        />
      ) : null}
    </VerificationCardShell>
  );
}
