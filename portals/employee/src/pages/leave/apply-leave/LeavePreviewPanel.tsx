import { Alert, AlertTitle, Box, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { firstGraphQLError } from '@duncit/utils';
import type { LeavePreviewState } from './useLeavePreview';

function PreviewBody({ state }: Readonly<{ state: LeavePreviewState }>) {
  const { t } = useTranslation();
  if (state.loading) {
    return (
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        {t('employeeSelf.leave.preview.loading')}
      </Typography>
    );
  }
  if (!state.preview) {
    return <Alert severity="warning">{firstGraphQLError(state.error)?.message ?? t('employeeSelf.leave.preview.failed')}</Alert>;
  }
  const { days, available, available_after: after } = state.preview;
  const paid = typeof available === 'number' && typeof after === 'number';
  const overdrawn = paid && after < 0;
  return (
    <Alert severity={overdrawn ? 'warning' : 'info'} data-testid="leave-preview">
      <AlertTitle>{t('employeeSelf.leave.preview.days', { vars: { days } })}</AlertTitle>
      {paid ? (
        <>
          <div>{t('employeeSelf.leave.preview.available', { vars: { count: available } })}</div>
          <div>{t('employeeSelf.leave.preview.after', { vars: { count: after } })}</div>
          {overdrawn && <div>{t('employeeSelf.leave.preview.overdrawn')}</div>}
        </>
      ) : (
        t('employeeSelf.leave.preview.unpaid')
      )}
    </Alert>
  );
}

/** The live cost of the request: announced politely as it changes, absent until the form is valid. */
export default function LeavePreviewPanel({ state }: Readonly<{ state: LeavePreviewState }>) {
  return (
    <Box aria-live="polite" aria-atomic="true">
      {state.ready && <PreviewBody state={state} />}
    </Box>
  );
}
