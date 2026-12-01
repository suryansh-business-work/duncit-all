import { useMutation } from '@apollo/client/react';
import { Alert, Box, Stack, Typography } from '@mui/material';
import RefreshIcon from '@mui/icons-material/Refresh';
import type { MutationWaSyncMessagesArgs } from '@duncit/gql-types';
import { DuncitButton } from '@duncit/buttons';
import { notify } from '@duncit/dialogs';
import { fireAndForget, logs } from '@duncit/logs';
import { useTranslation } from '@duncit/shell';
import { DuncitTabs, tabPanelProps, useTabParam } from '@duncit/tabs';
import WaConnectHelp from '../WaConnectHelp';
import { useWaAccountList } from '../useWaAccountList';
import { useWaAction } from '../useWaAction';
import { WA_SYNC_MESSAGES } from '../waOps.gql';
import Composer from './Composer';
import MessageList from './MessageList';
import { useWaMessages } from './useWaMessages';

type ChatTab = 'direct' | 'groups';
const TAB_PREFIX = 'wa-chat';

interface Props {
  phone: string;
  name: string;
  /** The lead with this number; enables Write with AI. */
  leadId?: string;
  /** Why the person cannot be written to; turns the composer off. */
  blockedReason?: string | null;
  /** Text to start the composer from, e.g. a reply AI suggested. */
  initialText?: string;
}

/** One person's WhatsApp: direct chat with a composer, and what they wrote in shared groups. */
export default function WaConversation({ phone, name, leadId, blockedReason, initialText }: Readonly<Props>) {
  const { t } = useTranslation();
  const tabs = useTabParam<ChatTab>({
    items: [
      { value: 'direct', label: t('crmWaGen.chat.direct') },
      { value: 'groups', label: t('crmWaGen.chat.groups') },
    ],
    fallback: 'direct',
    param: 'selectedtab_chat',
  });
  const accounts = useWaAccountList();
  const direct = tabs.value === 'direct';
  const chat = useWaMessages(phone, direct ? 'DIRECT' : 'GROUPS');
  const { run, saving, error, clearError } = useWaAction('WaConversation');
  const [syncMessages] = useMutation<{ waSyncMessages: number }, MutationWaSyncMessagesArgs>(WA_SYNC_MESSAGES);

  const refresh = () =>
    run('sync', async () => {
      const { data } = await syncMessages({ variables: { phone } });
      const count = data?.waSyncMessages ?? 0;
      notify(count > 0 ? t('crmWaGen.chat.synced', { count }) : t('crmWaGen.chat.nothingNew'), 'success');
      await chat.refetch();
    });

  return (
    <Stack spacing={1.5} data-testid="wa-conversation">
      <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }}>
        <DuncitTabs {...tabs} idPrefix={TAB_PREFIX} aria-label={t('crmWaGen.chat.scopeLabel')} />
        <DuncitButton size="small" startIcon={<RefreshIcon />} loading={saving} onClick={() => fireAndForget(refresh(), logs.portal.crm, 'WaConversation', 'refresh')}>
          {t('crmWaGen.chat.refresh')}
        </DuncitButton>
      </Stack>
      <WaConnectHelp accounts={accounts} />
      {error ? (
        <Alert severity="error" onClose={clearError}>
          {error}
        </Alert>
      ) : null}
      <Box {...tabPanelProps(TAB_PREFIX, tabs.value)}>
        <Stack spacing={1.5}>
          <MessageList chat={chat} name={name} accounts={accounts} emptyText={direct ? t('crmWaGen.chat.emptyDirect') : t('crmWaGen.chat.emptyGroups')} />
          {direct ? (
            <Composer phone={phone} accounts={accounts} leadId={leadId} blockedReason={blockedReason} initialText={initialText} onSent={chat.refetch} />
          ) : (
            <Typography variant="caption" sx={{ color: 'text.secondary' }}>
              {t('crmWaGen.chat.groupsHint')}
            </Typography>
          )}
        </Stack>
      </Box>
    </Stack>
  );
}
