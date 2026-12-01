import { useId, useState } from 'react';
import { Link as RouterLink } from 'react-router';
import { Alert, FormControlLabel, FormHelperText, Link, Stack, Switch } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import { fireAndForget, logs } from '@duncit/logs';
import { useUserData } from '@duncit/user-context';
import { DM_AUTOMATION_PATH } from '../../../lib/routes';
import type { SocialConversation } from '../../inbox-page/dm.queries';
import { PAUSE_LABEL } from '../copy';
import { DEFAULT_REPLY_OPTIONS, ReplyOptionsDialog, type SocialReplyLanguage, type SocialReplyOptions } from '../reply-options-form';
import { canManageChats } from '../roles';
import AutoReplyOptions from './AutoReplyOptions';

interface Props {
  conversation: SocialConversation;
  /** The language the person writes in; null when their messages do not say. */
  detected: SocialReplyLanguage | null;
  busy: boolean;
  onToggle: (enabled: boolean, options?: SocialReplyOptions) => Promise<boolean>;
}

/**
 * Under the message box: let the AI answer this chat by itself. Switching it on
 * asks first what it goes by and in which language, because it then writes to a
 * person with nobody pressing Send; anyone who works the chat may switch it
 * off. While it is paused this says why and how it goes on.
 */
export default function AutoReplySwitch({ conversation, detected, busy, onToggle }: Readonly<Props>) {
  const { t } = useTranslation();
  const { user } = useUserData();
  const hintId = useId();
  const [asking, setAsking] = useState(false);
  const { enabled, paused, pause_reason: reason, options } = conversation.ai_reply;
  const mayStart = canManageChats(user?.roles);
  const start = async (picked: SocialReplyOptions) => {
    if (await onToggle(true, picked)) setAsking(false);
  };
  const turn = (on: boolean) => {
    if (on) setAsking(true);
    else fireAndForget(onToggle(false), logs.portal.marketing, 'chats', 'setAutoReply');
  };
  return (
    <Stack spacing={1} data-testid="chat-auto-reply">
      {enabled && paused && (
        <Alert
          severity="warning"
          data-testid="chat-auto-reply-paused"
          action={
            mayStart && (
              <DuncitButton size="small" color="inherit" onClick={() => turn(true)} loading={busy} data-testid="chat-auto-reply-resume">
                {t('marketing.chats.autoReplyResume')}
              </DuncitButton>
            )
          }
        >
          {t(reason ? PAUSE_LABEL[reason] : 'marketing.chats.pauseFailed')}
        </Alert>
      )}
      <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
        <FormControlLabel
          control={
            <Switch
              checked={enabled}
              disabled={busy || (!enabled && !mayStart)}
              onChange={(event) => turn(event.target.checked)}
              slotProps={{ input: { 'aria-describedby': hintId } }}
              data-testid="chat-auto-reply-switch"
            />
          }
          label={t('marketing.chats.autoReply')}
        />
        <FormHelperText id={hintId} sx={{ m: 0, flex: 1 }}>
          {mayStart || enabled ? t('marketing.chats.autoReplyHint') : t('marketing.chats.autoReplyManagers')}
        </FormHelperText>
        <Link component={RouterLink} to={DM_AUTOMATION_PATH} variant="caption">
          {t('marketing.chats.autoReplySettings')}
        </Link>
      </Stack>
      {enabled && <AutoReplyOptions options={options} detected={detected} onChange={mayStart ? () => setAsking(true) : null} />}
      {asking && (
        <ReplyOptionsDialog
          purpose={enabled && !paused ? 'CHANGE_AUTO_REPLY' : 'AUTO_REPLY'}
          initial={options ?? DEFAULT_REPLY_OPTIONS}
          detected={detected}
          busy={busy}
          onSubmit={start}
          onCancel={() => setAsking(false)}
        />
      )}
    </Stack>
  );
}
