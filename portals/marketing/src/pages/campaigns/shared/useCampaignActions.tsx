import { useCallback, useState, type ReactNode } from 'react';
import { useApolloClient } from '@apollo/client/react';
import type { DocumentNode } from 'graphql';
import { useNavigate } from 'react-router';
import CancelIcon from '@mui/icons-material/Cancel';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlined';
import EditIcon from '@mui/icons-material/Edit';
import PauseIcon from '@mui/icons-material/Pause';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import ReplayIcon from '@mui/icons-material/Replay';
import SendIcon from '@mui/icons-material/Send';
import StopIcon from '@mui/icons-material/Stop';
import { notifyError, notifySuccess, useConfirm } from '@duncit/dialogs';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import { editCampaignPath, newCampaignPath } from '../channels';
import { hasWizard } from '../registry';
import {
  CANCEL_CAMPAIGN,
  DELETE_CAMPAIGN,
  END_CAMPAIGN,
  LAUNCH_CAMPAIGN,
  PAUSE_CAMPAIGN,
  RESUME_CAMPAIGN,
  RETRY_CAMPAIGN,
  type CampaignAction,
  type CampaignRow,
} from '../queries';
import { confirmOf, type ConfirmedAction } from './action-copy';

const MUTATIONS: Readonly<Record<ConfirmedAction, DocumentNode>> = {
  LAUNCH: LAUNCH_CAMPAIGN,
  PAUSE: PAUSE_CAMPAIGN,
  RESUME: RESUME_CAMPAIGN,
  CANCEL: CANCEL_CAMPAIGN,
  RETRY: RETRY_CAMPAIGN,
  END: END_CAMPAIGN,
  DELETE: DELETE_CAMPAIGN,
};

export const ACTION_ICONS: Readonly<Record<CampaignAction, ReactNode>> = {
  EDIT: <EditIcon fontSize="small" />,
  LAUNCH: <SendIcon fontSize="small" />,
  PAUSE: <PauseIcon fontSize="small" />,
  RESUME: <PlayArrowIcon fontSize="small" />,
  CANCEL: <CancelIcon fontSize="small" />,
  RETRY: <ReplayIcon fontSize="small" />,
  END: <StopIcon fontSize="small" />,
  DELETE: <DeleteOutlineIcon fontSize="small" />,
  DUPLICATE: <ContentCopyIcon fontSize="small" />,
};

/** What can be done with a campaign from this console: Edit and Duplicate need the channel's wizard. */
export const offeredActions = ({ channel, actions }: Pick<CampaignRow, 'channel' | 'actions'>): CampaignAction[] =>
  actions.filter((action) => (action !== 'EDIT' && action !== 'DUPLICATE') || hasWizard(channel));

/** Do one thing to a campaign: ask, do it, say so. `onDone` is told which, once it is done. */
export function useCampaignActions(onDone: (action: ConfirmedAction, campaign: CampaignRow) => void) {
  const { t } = useTranslation();
  const client = useApolloClient();
  const navigate = useNavigate();
  const confirm = useConfirm();
  const [busy, setBusy] = useState(false);

  const act = useCallback(
    async (action: ConfirmedAction, campaign: CampaignRow) => {
      const { question, done } = confirmOf(t, action, campaign);
      if (!(await confirm(question))) return;
      setBusy(true);
      try {
        const { channel, id } = campaign;
        const schedule = action === 'LAUNCH' ? { schedule: { when: 'NOW' } } : {};
        await client.mutate({ mutation: MUTATIONS[action], variables: { channel, id, ...schedule } });
        notifySuccess(done);
        onDone(action, campaign);
      } catch (error) {
        notifyError(parseApiError(error, t('marketing.campaigns.confirm.failed')));
      } finally {
        setBusy(false);
      }
    },
    [client, confirm, onDone, t],
  );

  const run = useCallback(
    (action: CampaignAction, campaign: CampaignRow): Promise<void> => {
      const { channel, id } = campaign;
      if (action === 'EDIT') return Promise.resolve(navigate(editCampaignPath(channel, id)));
      if (action === 'DUPLICATE') return Promise.resolve(navigate(newCampaignPath(channel, id)));
      return act(action, campaign);
    },
    [act, navigate],
  );

  return { run, busy };
}
