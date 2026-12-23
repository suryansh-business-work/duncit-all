import { useState } from 'react';
import { Stack } from '@mui/material';
import CancelIcon from '@mui/icons-material/Cancel';
import DeleteIcon from '@mui/icons-material/Delete';
import DownloadIcon from '@mui/icons-material/Download';
import FactCheckIcon from '@mui/icons-material/FactCheck';
import LoginIcon from '@mui/icons-material/Login';
import ReplayIcon from '@mui/icons-material/Replay';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import StopCircleIcon from '@mui/icons-material/StopCircle';
import { DuncitButton } from '@duncit/buttons';
import { ConfirmDialog } from '@duncit/dialogs';
import { useTranslation } from '../i18n';
import { meetingActions } from '../meeting';
import type { NotetakerMeetingDetail } from '../operations';
import type { DetailActionsApi } from './useDetailActions';

interface Props {
  meeting: NotetakerMeetingDetail;
  api: DetailActionsApi;
}

/** The buttons this meeting allows right now; Delete asks first. */
export default function DetailActions({ meeting, api }: Readonly<Props>) {
  const { t } = useTranslation();
  const [confirming, setConfirming] = useState(false);
  const allowed = meetingActions(meeting);
  const { busy } = api;
  return (
    <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1 }} data-testid="notetaker-detail-actions">
      {allowed.joinNow && (
        <DuncitButton variant="contained" startIcon={<LoginIcon />} disabled={busy} onClick={api.joinNow}>
          {t('notetaker.actions.joinNow')}
        </DuncitButton>
      )}
      {allowed.stop && (
        <DuncitButton variant="contained" color="error" startIcon={<StopCircleIcon />} disabled={busy} onClick={api.stop}>
          {t('notetaker.actions.stop')}
        </DuncitButton>
      )}
      {allowed.cancel && (
        <DuncitButton variant="outlined" color="error" startIcon={<CancelIcon />} disabled={busy} onClick={api.cancel}>
          {t('notetaker.actions.cancel')}
        </DuncitButton>
      )}
      {allowed.retry && (
        <DuncitButton variant="outlined" startIcon={<ReplayIcon />} disabled={busy} onClick={api.retry}>
          {t('notetaker.actions.retry')}
        </DuncitButton>
      )}
      {allowed.review && (
        <DuncitButton variant="contained" color="success" startIcon={<FactCheckIcon />} disabled={busy} onClick={() => api.review(allowed.review === 'crm')}>
          {t(allowed.review === 'crm' ? 'notetaker.actions.reviewSave' : 'notetaker.actions.markReviewed')}
        </DuncitButton>
      )}
      {allowed.regenerate && (
        <DuncitButton variant="outlined" startIcon={<AutoAwesomeIcon />} disabled={busy} onClick={api.regenerate}>
          {t('notetaker.actions.regenerate')}
        </DuncitButton>
      )}
      {allowed.exportable && (
        <>
          <DuncitButton variant="outlined" startIcon={<DownloadIcon />} onClick={() => api.exportAs('MARKDOWN')}>
            {t('notetaker.actions.exportMarkdown')}
          </DuncitButton>
          <DuncitButton variant="outlined" startIcon={<DownloadIcon />} onClick={() => api.exportAs('TEXT')}>
            {t('notetaker.actions.exportText')}
          </DuncitButton>
        </>
      )}
      {allowed.remove && (
        <DuncitButton color="error" startIcon={<DeleteIcon />} disabled={busy} onClick={() => setConfirming(true)}>
          {t('notetaker.actions.delete')}
        </DuncitButton>
      )}
      <ConfirmDialog
        open={confirming}
        title={t('notetaker.confirm.deleteTitle')}
        message={t('notetaker.confirm.deleteMessage')}
        confirmLabel={t('notetaker.actions.delete')}
        destructive
        busy={busy}
        onClose={() => setConfirming(false)}
        onConfirm={async () => {
          setConfirming(false);
          await api.remove();
        }}
      />
    </Stack>
  );
}
