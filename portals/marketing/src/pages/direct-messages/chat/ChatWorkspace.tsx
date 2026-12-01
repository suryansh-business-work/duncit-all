import { useCallback, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { Card, Stack, Typography } from '@mui/material';
import AddCommentOutlinedIcon from '@mui/icons-material/AddCommentOutlined';
import { DuncitButton } from '@duncit/buttons';
import { useTabParam, type DuncitTabItem } from '@duncit/tabs';
import { PageHeader } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import type { Translate } from '@duncit/shell';
import { NewMessageDialog } from '../../inbox-page/new-message-form';
import { PLATFORM_LABEL } from '../../social-accounts-page/copy';
import ChatTools from '../ChatTools';
import type { SocialChatChannel } from '../queries';
import ChatList from './ChatList';
import OpenChat from './OpenChat';
import { useChatList, type ChatListTab } from './useChatList';

const listTabs = (t: Translate): DuncitTabItem<ChatListTab>[] => [
  { value: 'all', label: t('marketing.chats.tabAll') },
  { value: 'unread', label: t('marketing.chats.tabUnread') },
  { value: 'mine', label: t('marketing.chats.tabMine') },
  { value: 'flagged', label: t('marketing.chats.tabFlagged') },
];

/** The list narrows the chat on a wide screen; on a narrow one it is the list or the chat. */
const LIST_WIDTH = { md: 320 } as const;

/** A network's chats: the list, the open chat (`?chat=`) and its details, with the network's AI review and export above. */
export default function ChatWorkspace({ channel }: Readonly<{ channel: SocialChatChannel }>) {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const openId = params.get('chat');
  const tabs = useTabParam<ChatListTab>({ items: listTabs(t), fallback: 'all', param: 'list' });
  const [accountId, setAccountId] = useState('');
  const [composing, setComposing] = useState(false);
  const list = useChatList(channel.platform, tabs.value, accountId);
  const ready = channel.accounts.filter((account) => account.ready);
  const senders = ready.map(({ id, name, status, missing_permission }) => ({ id, name, status, platform: channel.platform, messaging_missing_permission: missing_permission }));

  const open = (id: string | null) =>
    setParams((before) => {
      const next = new URLSearchParams(before);
      if (id) next.set('chat', id);
      else next.delete('chat');
      return next;
    });
  // One function for as long as a chat is open, so reading it does not start again with every poll of the list.
  const reload = useRef(list.reload);
  reload.current = list.reload;
  const changed = useCallback(() => reload.current(), []);

  return (
    <Stack spacing={2} sx={{ p: 2 }} data-testid="dm-chat-page">
      <PageHeader
        title={t('marketing.chats.networkTitle', { vars: { network: t(PLATFORM_LABEL[channel.platform]) } })}
        subtitle={t('marketing.chats.networkSubtitle')}
        actions={
          <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
            <ChatTools scope={{ platform: channel.platform }} onOpenChat={open} />
            <DuncitButton variant="contained" startIcon={<AddCommentOutlinedIcon />} onClick={() => setComposing(true)} data-testid="inbox-new-message">
              {t('marketing.inbox.newMessage')}
            </DuncitButton>
          </Stack>
        }
      />
      <Card variant="outlined" sx={(theme) => ({ display: 'flex', height: `calc(100dvh - ${theme.spacing(26)})`, minHeight: theme.spacing(60) })}>
        <Stack sx={{ width: { xs: '100%', ...LIST_WIDTH }, flexShrink: 0, display: { xs: openId ? 'none' : 'flex', md: 'flex' }, borderRight: { md: 1 }, borderColor: { md: 'divider' }, minHeight: 0 }}>
          <ChatList list={list} tabs={tabs} accounts={ready} accountId={accountId} onAccount={setAccountId} openId={openId} onOpen={open} />
        </Stack>
        {openId ? (
          <OpenChat key={openId} id={openId} channel={channel} onBack={() => open(null)} onChanged={changed} onOpenChat={open} />
        ) : (
          <Stack sx={{ flex: 1, display: { xs: 'none', md: 'flex' }, alignItems: 'center', justifyContent: 'center', p: 2 }}>
            <Typography color="text.secondary">{t('marketing.chats.pickChat')}</Typography>
          </Stack>
        )}
      </Card>
      {composing && (
        <NewMessageDialog
          accounts={senders}
          onClose={() => setComposing(false)}
          onSent={(id) => {
            setComposing(false);
            open(id);
            changed();
          }}
        />
      )}
    </Stack>
  );
}
