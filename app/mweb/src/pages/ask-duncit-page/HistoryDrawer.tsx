import { useState } from 'react';
import { useNavigate } from 'react-router';
import { useMutation, useQuery } from '@apollo/client/react';
import { Box, Drawer, Stack, Typography } from '@mui/material';
import { useConfirm } from '@duncit/dialogs';
import { DuncitTabs, tabPanelProps, useTabParam, type DuncitTabItem } from '@duncit/tabs';
import { SEARCH_DEBOUNCE_MS } from '@duncit/utils';
import { useTranslation } from '../../i18n/useTranslation';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';
import { notifyError } from '../../components/notify';
import AskBackButton from './AskBackButton';
import HistoryChats from './HistoryChats';
import HistoryMemory from './HistoryMemory';
import { askGroundSx } from './askSurface';
import { ASK_DUNCIT_CONVERSATIONS, ASK_DUNCIT_MEMORY, DELETE_ASK_DUNCIT_CONVERSATION, FORGET_ASK_DUNCIT_FACT, type ConversationItem } from './queries';

type HistoryTab = 'chats' | 'memory';

/** The URL key of the chats / memory strip: the page itself has no tabs. */
const TAB_KEY = 'selectedtab_ask';
const TAB_IDS = 'ask-duncit-history';

interface Props {
  open: boolean;
  activeId: string | null;
  showMemory: boolean;
  onClose: () => void;
}

/** Chat history (search, open, delete) and what Ask Duncit remembers about the person. Native twin: AskHistorySheet. */
export default function HistoryDrawer({ open, activeId, showMemory, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const confirm = useConfirm();
  const [search, setSearch] = useState('');
  const settled = useDebouncedValue(search.trim(), SEARCH_DEBOUNCE_MS);
  const list = useQuery<{ askDuncitConversations: { items: ConversationItem[]; has_more: boolean } }>(ASK_DUNCIT_CONVERSATIONS, {
    variables: { search: settled || null },
    skip: !open,
    fetchPolicy: 'cache-and-network',
  });
  const memory = useQuery<{ askDuncitMemory: Array<{ id: string; text: string }> }>(ASK_DUNCIT_MEMORY, { skip: !open || !showMemory, fetchPolicy: 'cache-and-network' });
  const [remove] = useMutation(DELETE_ASK_DUNCIT_CONVERSATION);
  const [forget] = useMutation(FORGET_ASK_DUNCIT_FACT);
  const items = list.data?.askDuncitConversations.items ?? [];
  const page = list.data?.askDuncitConversations;
  const facts = memory.data?.askDuncitMemory ?? [];
  const tabItems: DuncitTabItem<HistoryTab>[] = [
    { value: 'chats', label: `${t('askDuncit.history.chatsTab')} ${items.length}${page?.has_more ? '+' : ''}` },
    { value: 'memory', label: `${t('askDuncit.history.memoryTab')} ${facts.length}` },
  ];
  const tabs = useTabParam<HistoryTab>({ items: tabItems, fallback: 'chats', param: TAB_KEY });
  const shownTab = showMemory ? tabs.value : 'chats';

  const openConversation = (id: string) => {
    navigate(`/ask-duncit/${id}`);
    onClose();
  };

  const onDelete = async (item: ConversationItem) => {
    const ok = await confirm({ title: t('askDuncit.history.deleteTitle'), message: item.title, confirmLabel: t('askDuncit.history.delete'), destructive: true });
    if (!ok) return;
    try {
      await remove({ variables: { id: item.id } });
      await list.refetch();
      if (item.id === activeId) navigate('/ask-duncit');
    } catch {
      notifyError(t('askDuncit.errors.INTERNAL'));
    }
  };

  const loadMore = () => {
    const last = items[items.length - 1];
    if (!last?.last_message_at) return;
    list
      .fetchMore({
        variables: { before: last.last_message_at },
        updateQuery: (prev, { fetchMoreResult }) => {
          // "Show more" tapped twice answers the same page twice: each chat is listed once.
          const shown = new Set(prev.askDuncitConversations.items.map((item) => item.id));
          return {
            askDuncitConversations: {
              items: [...prev.askDuncitConversations.items, ...fetchMoreResult.askDuncitConversations.items.filter((item) => !shown.has(item.id))],
              has_more: fetchMoreResult.askDuncitConversations.has_more,
            },
          };
        },
      })
      .catch(() => notifyError(t('askDuncit.errors.INTERNAL')));
  };

  const onForget = (id: string) => {
    forget({ variables: { id } })
      .then(() => memory.refetch())
      .catch(() => notifyError(t('askDuncit.errors.INTERNAL')));
  };

  return (
    <Drawer
      anchor="right"
      open={open}
      onClose={onClose}
      slotProps={{ paper: { sx: [{ width: { xs: '100%', sm: 420 }, bgcolor: 'background.default' }, askGroundSx] } }}
    >
      <Stack direction="row" sx={{ alignItems: 'center', gap: 1.5, px: 2, py: 1.5 }}>
        <AskBackButton onClick={onClose} />
        <Typography variant="h6" component="h2" sx={{ flex: 1, fontWeight: 700 }}>
          {t('askDuncit.history.title')}
        </Typography>
      </Stack>
      {showMemory && (
        <Box sx={{ px: 2 }}>
          <DuncitTabs {...tabs} idPrefix={TAB_IDS} variant="fullWidth" />
        </Box>
      )}
      <Box {...(showMemory ? tabPanelProps(TAB_IDS, shownTab) : {})} sx={{ flex: 1, overflowY: 'auto', p: 2 }}>
        {shownTab === 'chats' ? (
          <HistoryChats
            items={items}
            loading={list.loading}
            hasMore={Boolean(page?.has_more)}
            activeId={activeId}
            search={search}
            onSearch={setSearch}
            onOpen={openConversation}
            onDelete={(item) => {
              onDelete(item).catch(() => undefined);
            }}
            onMore={loadMore}
          />
        ) : (
          <HistoryMemory facts={facts} onForget={onForget} />
        )}
      </Box>
    </Drawer>
  );
}
