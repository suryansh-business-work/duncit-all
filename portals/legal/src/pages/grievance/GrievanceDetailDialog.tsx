import { useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { Alert, Dialog, DialogActions, DialogContent, DialogTitle, Divider, Stack, Typography } from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import { DuncitButton, DuncitIconButton } from '@duncit/buttons';
import type { ComplaintAnswerValues } from '@duncit/forms/schemas';
import { useTranslation } from '@duncit/shell';
import { parseApiError } from '@duncit/utils';
import { UPDATE_GRIEVANCE_STATUS, type GrievanceTicket } from '../../graphql/grievance';
import { GrievanceAnswerForm, GRIEVANCE_ANSWER_FORM_ID } from './grievance-answer';
import GrievanceFacts from './GrievanceFacts';
import GrievanceHistory from './GrievanceHistory';

interface Props {
  ticket: GrievanceTicket;
  formatDateTime: (value: Date) => string;
  onClose: () => void;
  onSaved: () => void;
}

/**
 * One grievance, and the only two things staff can change about it.
 *
 * What the complainant wrote is shown but never editable: a grievance record
 * that staff can rewrite is not a record.
 */
export default function GrievanceDetailDialog({ ticket, formatDateTime, onClose, onSaved }: Readonly<Props>) {
  const { t } = useTranslation();
  const [error, setError] = useState('');
  const [save, { loading }] = useMutation(UPDATE_GRIEVANCE_STATUS, { refetchQueries: ['GrievanceStats'] });

  const apply = async (input: ComplaintAnswerValues) => {
    setError('');
    try {
      await save({ variables: { id: ticket.id, input } });
      onSaved();
    } catch (e) {
      setError(parseApiError(e));
    }
  };

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm" data-testid="grievance-dialog">
      <DialogTitle sx={{ pr: 6 }} data-testid="grievance-dialog-title">
        {t('legal.grievance.dialogTitle')}
        <Typography variant="caption" component="div" data-testid="grievance-dialog-no" sx={{ color: 'text.secondary' }}>
          {ticket.grievance_no}
        </Typography>
        <DuncitIconButton
          onClick={onClose}
          data-testid="grievance-dialog-close-icon"
          aria-label={t('shell.common.close')}
          sx={{ position: 'absolute', right: 8, top: 8, color: 'text.secondary' }}
        >
          <CloseIcon />
        </DuncitIconButton>
      </DialogTitle>

      <DialogContent dividers>
        <Stack spacing={2}>
          {error && <Alert severity="error">{error}</Alert>}
          <GrievanceFacts ticket={ticket} formatDateTime={formatDateTime} />
          <Divider />
          <Stack spacing={0.5}>
            <Typography variant="caption" sx={{ color: 'text.secondary' }}>
              {t('legal.grievance.colSubject')}
            </Typography>
            <Typography variant="body2" data-testid="grievance-dialog-subject" sx={{ fontWeight: 700 }}>
              {ticket.subject}
            </Typography>
          </Stack>
          <Stack spacing={0.5}>
            <Typography variant="caption" sx={{ color: 'text.secondary' }}>
              {t('legal.grievance.theirWords')}
            </Typography>
            <Typography variant="body2" data-testid="grievance-dialog-description" sx={{ whiteSpace: 'pre-wrap' }}>
              {ticket.description}
            </Typography>
          </Stack>
          <Divider />
          <GrievanceAnswerForm ticket={ticket} onSubmit={apply} />
          <GrievanceHistory history={ticket.history} formatDateTime={formatDateTime} />
        </Stack>
      </DialogContent>

      <DialogActions>
        <DuncitButton onClick={onClose} data-testid="grievance-dialog-close">
          {t('shell.common.close')}
        </DuncitButton>
        <DuncitButton
          type="submit"
          form={GRIEVANCE_ANSWER_FORM_ID}
          variant="contained"
          disabled={loading}
          data-testid="grievance-dialog-apply"
        >
          {t('legal.grievance.apply')}
        </DuncitButton>
      </DialogActions>
    </Dialog>
  );
}
