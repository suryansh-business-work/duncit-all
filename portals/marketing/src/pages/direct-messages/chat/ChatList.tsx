import { Alert, Box, InputAdornment, LinearProgress, List, MenuItem, Stack, TextField, Typography } from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import { DuncitButton } from '@duncit/buttons';
import { DuncitTabs, tabPanelProps, type DuncitTabsState } from '@duncit/tabs';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import type { SocialChatAccount } from '../queries';
import ChatListItem from './ChatListItem';
import type { ChatListTab, useChatList } from './useChatList';

interface Props {
  list: ReturnType<typeof useChatList>;
  tabs: DuncitTabsState<ChatListTab>;
  accounts: readonly SocialChatAccount[];
  /** '' for every account. */
  accountId: string;
  onAccount: (id: string) => void;
  openId: string | null;
  onOpen: (id: string) => void;
}

/** The network's chats: searched, narrowed by a tab and (with several accounts) by account, latest first. */
export default function ChatList({ list, tabs, accounts, accountId, onAccount, openId, onOpen }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Stack sx={{ height: '100%', minHeight: 0 }} data-testid="chat-list">
      <Stack spacing={1} sx={{ p: 1.5 }}>
        <TextField
          size="small"
          fullWidth
          label={t('marketing.chats.search')}
          value={list.search}
          onChange={(event) => list.setSearch(event.target.value)}
          slotProps={{
            input: {
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon fontSize="small" />
                </InputAdornment>
              ),
            },
          }}
        />
        {accounts.length > 1 && (
          <TextField select size="small" fullWidth label={t('marketing.chats.account')} value={accountId} onChange={(event) => onAccount(event.target.value)}>
            <MenuItem value="">{t('marketing.chats.allAccounts')}</MenuItem>
            {accounts.map((account) => (
              <MenuItem key={account.id} value={account.id}>
                {account.name || account.handle}
              </MenuItem>
            ))}
          </TextField>
        )}
        <DuncitTabs {...tabs} idPrefix="chat-list" variant="fullWidth" aria-label={t('marketing.chats.listTabs')} />
      </Stack>
      <Box {...tabPanelProps('chat-list', tabs.value)} sx={{ flex: 1, minHeight: 0, overflowY: 'auto', px: 1 }}>
        {list.loading && <LinearProgress aria-label={t('marketing.chats.loading')} />}
        {list.error && <Alert severity="error">{parseApiError(list.error)}</Alert>}
        {list.rows.length === 0 && !list.loading && (
          <Typography variant="body2" color="text.secondary" sx={{ p: 2 }}>
            {t('marketing.chats.empty')}
          </Typography>
        )}
        <List disablePadding aria-label={t('marketing.chats.listLabel')}>
          {list.rows.map((chat) => (
            <ChatListItem key={chat.id} chat={chat} selected={chat.id === openId} onOpen={onOpen} />
          ))}
        </List>
        {list.showMore && (
          <DuncitButton fullWidth onClick={list.showMore} data-testid="chat-list-more">
            {t('marketing.chats.showMore')}
          </DuncitButton>
        )}
      </Box>
    </Stack>
  );
}
