import { Box, Stack, Typography } from '@mui/material';
import { EM_DASH } from '@duncit/table';
import { InfoRow } from '@duncit/ui';
import { formatDateTime, useTranslation } from '@duncit/app-settings';
import type { BankRequestDetail } from './queries';

const grid = { display: 'grid', gap: 3, gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' } };

/** The account asked for (number in full, to check against the proof) beside the one on record, and any decision already made. */
export default function BankRequestDetails({ detail }: Readonly<{ detail: BankRequestDetail }>) {
  const { t } = useTranslation();
  const { request, current } = detail;
  return (
    <Stack spacing={2}>
      <Box sx={grid}>
        <Stack spacing={1} data-testid="hr-bank-new-account">
          <Typography variant="subtitle2" component="h3">
            {t('hrOps.bank.detail.newAccount')}
          </Typography>
          <InfoRow label={t('hrOps.bank.detail.holder')} value={request.account_holder_name} />
          <InfoRow label={t('hrOps.bank.detail.number')} value={detail.account_number} valueWeight={700} testId="hr-bank-full-number" />
          <InfoRow label={t('hrOps.bank.detail.ifsc')} value={request.ifsc} />
          <InfoRow label={t('hrOps.bank.detail.bank')} value={request.bank_name ?? EM_DASH} />
          {request.note && <InfoRow label={t('hrOps.bank.detail.employeeNote')} value={request.note} />}
        </Stack>
        <Stack spacing={1} data-testid="hr-bank-current-account">
          <Typography variant="subtitle2" component="h3">
            {t('hrOps.bank.detail.currentAccount')}
          </Typography>
          {current?.account_number_masked ? (
            <>
              <InfoRow label={t('hrOps.bank.detail.holder')} value={current.account_holder_name ?? EM_DASH} />
              <InfoRow label={t('hrOps.bank.detail.number')} value={current.account_number_masked} />
              <InfoRow label={t('hrOps.bank.detail.ifsc')} value={current.ifsc ?? EM_DASH} />
              <InfoRow label={t('hrOps.bank.detail.bank')} value={current.bank_name ?? EM_DASH} />
            </>
          ) : (
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>
              {t('hrOps.bank.detail.noCurrent')}
            </Typography>
          )}
        </Stack>
      </Box>
      {request.decided_by && (
        <Typography variant="body2" data-testid="hr-bank-decision">
          {request.decided_at
            ? t('hrOps.bank.detail.decidedAt', { vars: { name: request.decided_by, when: formatDateTime(request.decided_at) } })
            : t('hrOps.bank.detail.decided', { vars: { name: request.decided_by } })}
          {request.decision_note ? ` ${request.decision_note}` : ''}
        </Typography>
      )}
    </Stack>
  );
}
