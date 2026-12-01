import { useState, type ReactNode } from 'react';
import { useMutation } from '@apollo/client/react';
import { Alert, Checkbox, FormControlLabel, Stack, Typography } from '@mui/material';
import CancelIcon from '@mui/icons-material/Cancel';
import PauseIcon from '@mui/icons-material/Pause';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import { DuncitButton } from '@duncit/buttons';
import { ConfirmDialog, notifySuccess } from '@duncit/dialogs';
import { fireAndForget, logs } from '@duncit/logs';
import { useTranslation } from '@duncit/shell';
import { useWaAction } from '../../../components/wa-shared/useWaAction';
import { WA_SET_BROADCAST_STATUS, type BroadcastRow } from '../waLeads.gql';

type Action = 'START' | 'PAUSE' | 'RESUME' | 'CANCEL';

/** What each status allows; the server refuses the rest. */
const ALLOWED: Readonly<Record<string, readonly Action[]>> = {
  DRAFT: ['START', 'CANCEL'],
  RUNNING: ['PAUSE', 'CANCEL'],
  PAUSED: ['RESUME', 'CANCEL'],
};

const LABEL: Readonly<Record<Action, string>> = {
  START: 'crmWaLeads.broadcast.start',
  PAUSE: 'crmWaLeads.broadcast.pause',
  RESUME: 'crmWaLeads.broadcast.resume',
  CANCEL: 'crmWaLeads.broadcast.cancel',
};
const TITLE: Readonly<Record<Action, string>> = {
  START: 'crmWaLeads.broadcast.startTitle',
  PAUSE: 'crmWaLeads.broadcast.pauseTitle',
  RESUME: 'crmWaLeads.broadcast.resumeTitle',
  CANCEL: 'crmWaLeads.broadcast.cancelTitle',
};
const BODY: Readonly<Record<Action, string>> = {
  START: 'crmWaLeads.broadcast.startBody',
  PAUSE: 'crmWaLeads.broadcast.pauseBody',
  RESUME: 'crmWaLeads.broadcast.resumeBody',
  CANCEL: 'crmWaLeads.broadcast.cancelBody',
};
const DONE: Readonly<Record<Action, string>> = {
  START: 'crmWaLeads.broadcast.startDone',
  PAUSE: 'crmWaLeads.broadcast.pauseDone',
  RESUME: 'crmWaLeads.broadcast.resumeDone',
  CANCEL: 'crmWaLeads.broadcast.cancelDone',
};
const ICON: Readonly<Record<Action, ReactNode>> = {
  START: <PlayArrowIcon />,
  PAUSE: <PauseIcon />,
  RESUME: <PlayArrowIcon />,
  CANCEL: <CancelIcon />,
};

interface Props {
  broadcast: Pick<BroadcastRow, 'id' | 'name' | 'status' | 'pending'>;
  /** True when the number's health says to stop sending. */
  stopped: boolean;
  onChanged: () => void;
}

/** Start, pause, resume and cancel, each after a yes. Starting needs the person's own word that it is fine. */
export default function BroadcastActions({ broadcast, stopped, onChanged }: Readonly<Props>) {
  const { t } = useTranslation();
  const [asking, setAsking] = useState<Action | null>(null);
  const [agreed, setAgreed] = useState(false);
  const [reminded, setReminded] = useState(false);
  const { run, saving, error, clearError } = useWaAction('WaBroadcast');
  const [setStatus] = useMutation<{ waSetBroadcastStatus: BroadcastRow }, { id: string; action: string }>(WA_SET_BROADCAST_STATUS);

  const ask = (action: Action) => {
    setAgreed(false);
    setReminded(false);
    clearError();
    setAsking(action);
  };

  const confirm = async (action: Action) => {
    if (action === 'START' && !agreed) {
      setReminded(true);
      return;
    }
    const done = await run(action.toLowerCase(), () => setStatus({ variables: { id: broadcast.id, action } }));
    setAsking(null);
    if (!done) return;
    notifySuccess(t(DONE[action]));
    onChanged();
  };

  const sends = (action: Action) => action === 'START' || action === 'RESUME';

  return (
    <Stack spacing={1}>
      {error && (
        <Alert severity="error" onClose={clearError} closeText={t('shell.common.close')}>
          {error}
        </Alert>
      )}
      <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
        {(ALLOWED[broadcast.status] ?? []).map((action) => (
          <DuncitButton
            key={action}
            size="small"
            variant={sends(action) ? 'contained' : 'outlined'}
            color={action === 'CANCEL' ? 'error' : 'primary'}
            startIcon={ICON[action]}
            disabled={sends(action) && stopped}
            onClick={() => ask(action)}
          >
            {t(LABEL[action])}
          </DuncitButton>
        ))}
      </Stack>
      {asking && (
        <ConfirmDialog
          open
          destructive={asking === 'CANCEL'}
          title={t(TITLE[asking])}
          message={
            <Stack spacing={1.5}>
              <Typography variant="body2">{t(BODY[asking], { vars: { name: broadcast.name, pending: broadcast.pending } })}</Typography>
              {asking === 'START' && (
                <FormControlLabel
                  control={<Checkbox checked={agreed} onChange={(event) => setAgreed(event.target.checked)} />}
                  label={t('crmWaLeads.send.agree')}
                />
              )}
              {asking === 'START' && reminded && !agreed && <Alert severity="error">{t('crmWaLeads.broadcast.agreeFirst')}</Alert>}
            </Stack>
          }
          confirmLabel={t(LABEL[asking])}
          loading={saving}
          onClose={() => setAsking(null)}
          onConfirm={() => fireAndForget(confirm(asking), logs.portal.crm, 'WaBroadcast', asking.toLowerCase())}
        />
      )}
    </Stack>
  );
}
