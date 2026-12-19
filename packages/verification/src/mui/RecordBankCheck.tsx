import { useState } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { Alert, Chip, Stack, Typography } from '@mui/material';
import RefreshIcon from '@mui/icons-material/Refresh';
import VerifiedUserIcon from '@mui/icons-material/VerifiedUser';
import { DuncitButton } from '@duncit/buttons';
import { submissionErrorMessage } from '../error-message';
import { TONE_CHIP_COLOR } from '../labels';
import { canStartRecordCheck, RECORD_CHECK_META, type BankRecordSource, type RecordBankCheck } from '../recordCheck';
import { useTranslation } from './i18n';
import { RECORD_BANK_CHECK, REFRESH_RECORD_BANK_CHECK, START_RECORD_BANK_CHECK } from './recordCheck.queries';

interface Props {
  source: BankRecordSource;
  /** The saved record. Nothing to check before it exists. */
  recordId: string;
  /** Called once a check changed the record's standing. */
  onChanged?: () => void;
}

/**
 * The ₹1 check of the payout account SAVED on a record. The account is read by
 * the server from the record, never sent from here, so a typed-but-unsaved
 * value is never what gets checked: save the details first, then verify.
 */
export default function RecordBankCheckControl({ source, recordId, onChanged }: Readonly<Props>) {
  const { t } = useTranslation();
  const [error, setError] = useState('');
  const variables = { source, record_id: recordId };
  const { data, refetch } = useQuery<{ recordBankCheck: RecordBankCheck }>(RECORD_BANK_CHECK, {
    variables,
    fetchPolicy: 'cache-and-network',
  });
  const [start, { loading: starting }] = useMutation(START_RECORD_BANK_CHECK);
  const [refresh, { loading: refreshing }] = useMutation(REFRESH_RECORD_BANK_CHECK);
  const check = data?.recordBankCheck;

  const run = async (action: typeof start | typeof refresh) => {
    setError('');
    try {
      await action({ variables });
      await refetch();
      onChanged?.();
    } catch (error_) {
      setError(submissionErrorMessage(error_, t('verification.recordCheck.couldNotCheck')));
    }
  };

  if (!check) return null;
  const meta = RECORD_CHECK_META[check.status];
  const running = check.status === 'IN_PROGRESS';

  return (
    <Stack spacing={0.75} data-testid="record-bank-check">
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
        <VerifiedUserIcon fontSize="small" color="primary" />
        <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
          {t('verification.recordCheck.title')}
        </Typography>
        <Chip size="small" color={TONE_CHIP_COLOR[meta.tone]} label={t(meta.labelKey)} data-testid="record-bank-check-status" />
      </Stack>
      {check.registered_name ? (
        <Typography variant="body2" data-testid="record-bank-check-name">
          {t('verification.bankRegisteredName')}: {check.registered_name}
        </Typography>
      ) : null}
      {check.failure_reason ? (
        <Typography variant="caption" role="status" sx={{ color: 'error.main' }}>
          {check.failure_reason}
        </Typography>
      ) : null}
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {check.can_check ? t('verification.recordCheck.note') : t('verification.recordCheck.saveFirst')}
      </Typography>
      {error ? <Alert severity="error">{error}</Alert> : null}
      <Stack direction="row" spacing={1}>
        {running ? (
          <DuncitButton
            size="small"
            variant="outlined"
            startIcon={<RefreshIcon />}
            disabled={refreshing}
            onClick={() => run(refresh)}
          >
            {t('verification.checkStatus')}
          </DuncitButton>
        ) : null}
        {canStartRecordCheck(check) ? (
          <DuncitButton size="small" variant="outlined" disabled={starting} onClick={() => run(start)}>
            {starting ? t('verification.verifyingBank') : t('verification.verifyBank')}
          </DuncitButton>
        ) : null}
      </Stack>
    </Stack>
  );
}
