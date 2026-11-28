import { useState } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { Dialog, DialogActions, DialogContent, DialogTitle, Stack, useMediaQuery } from '@mui/material';
import { useTheme } from '@mui/material/styles';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import CancelIcon from '@mui/icons-material/Cancel';
import { DuncitButton } from '@duncit/buttons';
import { QueryGuard, StatusChip } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { HR_BANK_REQUEST_STATUS_COLORS, HR_BANK_REQUEST_STATUS_KEYS } from '@duncit/utils';
import NoteDialog from '../../components/NoteDialog';
import { useHrWrite } from '../../lib/useHrWrite';
import BankRequestDetails from './BankRequestDetails';
import ProofPreview from './ProofPreview';
import { DECIDE_HR_BANK_CHANGE_REQUEST, HR_BANK_CHANGE_REQUEST, type BankRequestRow } from './queries';

interface Props {
  /** The change to open; null keeps the dialog closed and reads nothing. */
  requestId: string | null;
  onClose: () => void;
  onChanged: (row: BankRequestRow) => void;
}

/**
 * One salary-account change, read only when opened (each read is recorded):
 * the full new number, the account on record and the proof, with Approve or
 * Decline while it waits. Nobody decides their own change.
 */
export default function BankRequestDialog({ requestId, onClose, onChanged }: Readonly<Props>) {
  const { t } = useTranslation();
  const theme = useTheme();
  const fullScreen = useMediaQuery(theme.breakpoints.down('sm'));
  const write = useHrWrite();
  const [deciding, setDeciding] = useState<'approve' | 'decline' | null>(null);
  const { data, loading, error } = useQuery(HR_BANK_CHANGE_REQUEST, { variables: { id: requestId ?? '' }, skip: !requestId, fetchPolicy: 'network-only' });
  const [decide] = useMutation(DECIDE_HR_BANK_CHANGE_REQUEST);
  const detail = requestId && data?.hrBankChangeRequest.request.id === requestId ? data.hrBankChangeRequest : null;
  const request = detail?.request;

  const decideWith = (id: string, approve: boolean) => async (note: string) => {
    const row = await write(
      'decideHrBankChangeRequest',
      async () => (await decide({ variables: { id, approve, note: note || null } })).data?.decideHrBankChangeRequest,
      approve ? 'hrOps.bank.approved' : 'hrOps.bank.declined'
    );
    if (!row) return false;
    onChanged(row);
    onClose();
    return true;
  };

  return (
    <Dialog open={!!requestId} onClose={onClose} fullWidth maxWidth="md" fullScreen={fullScreen} aria-labelledby="hr-bank-request-title">
      <DialogTitle id="hr-bank-request-title">
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
          <span>{request ? t('hrOps.bank.detail.title', { vars: { name: request.employee_name, code: request.employee_code } }) : t('hrOps.bank.detail.loading')}</span>
          {request && <StatusChip status={request.status} colorMap={HR_BANK_REQUEST_STATUS_COLORS} label={t(HR_BANK_REQUEST_STATUS_KEYS[request.status])} />}
        </Stack>
      </DialogTitle>
      <DialogContent dividers>
        <QueryGuard loading={loading && !detail} error={detail ? undefined : error} errorText={t('hrOps.bank.detail.loadFailed')}>
          {detail && (
            <Stack spacing={3}>
              <BankRequestDetails detail={detail} />
              <ProofPreview detail={detail} />
            </Stack>
          )}
        </QueryGuard>
      </DialogContent>
      <DialogActions>
        <DuncitButton onClick={onClose} data-testid="hr-bank-request-close">
          {t('hrOps.common.close')}
        </DuncitButton>
        {request?.status === 'PENDING' && (
          <>
            <DuncitButton color="error" startIcon={<CancelIcon />} onClick={() => setDeciding('decline')} data-testid="hr-bank-request-decline">
              {t('hrOps.bank.decline')}
            </DuncitButton>
            <DuncitButton variant="contained" startIcon={<CheckCircleIcon />} onClick={() => setDeciding('approve')} data-testid="hr-bank-request-approve">
              {t('hrOps.bank.approve')}
            </DuncitButton>
          </>
        )}
      </DialogActions>
      {request && (
        <>
          <NoteDialog
            open={deciding === 'approve'}
            id="hr-bank-approve"
            title={t('hrOps.bank.approveTitle')}
            message={t('hrOps.bank.approveMessage')}
            label={t('hrOps.bank.approveNote')}
            required={false}
            submitLabel={t('hrOps.bank.approve')}
            onSubmit={decideWith(request.id, true)}
            onClose={() => setDeciding(null)}
          />
          <NoteDialog
            open={deciding === 'decline'}
            id="hr-bank-decline"
            title={t('hrOps.bank.declineTitle')}
            message={t('hrOps.bank.declineMessage')}
            label={t('hrOps.bank.declineNote')}
            required
            submitLabel={t('hrOps.bank.decline')}
            onSubmit={decideWith(request.id, false)}
            onClose={() => setDeciding(null)}
          />
        </>
      )}
    </Dialog>
  );
}
