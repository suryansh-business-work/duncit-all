import { useRef, useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { Box, Snackbar } from '@mui/material';
import {
  CLAIM_SUPPORT_CHAT,
  MARK_SUPPORT_CHAT_READ,
  SEND_SUPPORT_CHAT_MESSAGE,
  type SupportChatMessage,
  type SupportChatSession,
} from '../../../graphql/supportChat';
import { useSupportSocket, type ChatTypingPayload } from '../../../lib/useSupportSocket';
import CreateUserDialog from '../CreateUserDialog';
import SessionInbox from './SessionInbox';
import ChatPane from './ChatPane';
import { useTranslation } from '@duncit/shell';
import { useChatActions } from './useChatActions';
import { useSessionList } from './useSessionList';
import { useSessionMessages } from './useSessionMessages';
import { useDeepLinkedSession } from './useDeepLinkedSession';

type Translate = ReturnType<typeof useTranslation>['t'];

function typingLabelFor(p: ChatTypingPayload, fallbackName: string, t: Translate): string {
  if (p.role === 'AGENT') return t('support.chat.agentTyping');
  return t('support.chat.userTyping', { vars: { name: p.name || fallbackName } });
}

export default function LiveChatPage() {
  const { t } = useTranslation();
  const {
    statusFilter,
    setStatusFilter,
    searchInput,
    setSearchInput,
    page,
    setPage,
    pageSize,
    setPageSize,
    sessionsQuery,
    sessions,
    totalSessions,
  } = useSessionList(t);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [attachments, setAttachments] = useState<string[]>([]);
  const [typingLabel, setTypingLabel] = useState<string | null>(null);
  const [createUserOpen, setCreateUserOpen] = useState(false);
  const [freshIds, setFreshIds] = useState<Set<string>>(new Set());
  const typingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const selectedIdRef = useRef<string | null>(null);
  selectedIdRef.current = selectedId;

  const actions = useChatActions(() => sessionsQuery.refetch());
  const thread = useSessionMessages(selectedId, actions.notify);

  const [sendMessage, { loading: sending }] = useMutation<any>(SEND_SUPPORT_CHAT_MESSAGE);
  const [markRead] = useMutation<any>(MARK_SUPPORT_CHAT_READ);
  const [claimChat] = useMutation<any>(CLAIM_SUPPORT_CHAT);

  const socketRef = useSupportSocket({
    onChatSessionNew: (sess: SupportChatSession) => {
      if (sess?.id) setFreshIds((prev) => new Set(prev).add(sess.id));
      sessionsQuery.refetch();
    },
    onChatSessionUpdate: () => sessionsQuery.refetch(),
    onChatMessage: (m: SupportChatMessage) => {
      if (m.session_id !== selectedIdRef.current) return;
      thread.append(m);
      if (m.sender_role === 'USER') {
        markRead({ variables: { session_id: m.session_id } }).catch(() => undefined);
      }
    },
    onChatTyping: (p: ChatTypingPayload) => {
      if (p.session_id !== selectedIdRef.current) return;
      const selected = sessions.find((s) => s.id === p.session_id);
      setTypingLabel(typingLabelFor(p, selected?.user.name ?? t('support.chat.fallbackUser'), t));
      if (typingTimer.current) clearTimeout(typingTimer.current);
      typingTimer.current = setTimeout(() => setTypingLabel(null), 2500);
    },
  });

  const selectSession = (id: string) => {
    if (id === selectedId) return;
    const prev = selectedId;
    setSelectedId(id);
    setTypingLabel(null);
    const socket = socketRef.current;
    if (socket) {
      if (prev) socket.emit('leave_support_session', prev);
      socket.emit('join_support_session', id);
    }
    setFreshIds((prev2) => {
      const next = new Set(prev2);
      next.delete(id);
      return next;
    });
    const session = sessions.find((x) => x.id === id);
    if (session && !session.agent_id && session.status !== 'CLOSED') {
      claimChat({ variables: { session_id: id } }).catch(() => undefined);
    }
    markRead({ variables: { session_id: id } }).then(() => sessionsQuery.refetch());
  };
  useDeepLinkedSession(Boolean(sessionsQuery.data), selectSession);

  const send = async () => {
    /* v8 ignore next -- `!selectedId` is defensive: the composer (and its send/Enter handlers) only render once a session is selected */
    if (!selectedId || (!text.trim() && attachments.length === 0)) return;
    await sendMessage({ variables: { session_id: selectedId, text: text.trim() || null, attachments } });
    setText('');
    setAttachments([]);
  };

  const selected = sessions.find((s) => s.id === selectedId);
  const emptyLabel = statusFilter === 'OPEN' ? 'No open chats.' : 'No resolved chats.';

  return (
    <Box sx={{ display: 'flex', height: 'calc(100dvh - 150px)', border: 1, borderColor: 'divider', borderRadius: 2, overflow: 'hidden', bgcolor: 'background.paper' }}>
      <SessionInbox
        statusFilter={statusFilter}
        onStatusChange={(v) => {
          setStatusFilter(v);
          setPage(0);
        }}
        searchInput={searchInput}
        onSearchChange={setSearchInput}
        sessions={sessions}
        loading={sessionsQuery.loading}
        selectedId={selectedId}
        freshIds={freshIds}
        emptyLabel={emptyLabel}
        onSelect={selectSession}
        page={page}
        pageSize={pageSize}
        total={totalSessions}
        onPageChange={setPage}
        onPageSizeChange={(size) => {
          setPageSize(size);
          setPage(0);
        }}
        onCreateUser={() => setCreateUserOpen(true)}
      />

      <ChatPane
        selected={selected}
        busy={thread.loading}
        messages={thread.messages}
        hasOlder={thread.hasMore}
        loadingOlder={thread.loadingOlder}
        onLoadOlder={thread.loadOlder}
        typingLabel={typingLabel}
        text={text}
        attachments={attachments}
        sending={sending}
        onResolve={() => {
          if (selected) actions.resolve(selected.id);
        }}
        onReopen={() => {
          if (selected) actions.reopen(selected.id);
        }}
        onDownload={(format) => {
          if (selected) actions.download(selected.id, format).catch((e: Error) => actions.notify(e.message));
        }}
        onEmail={(email) => {
          if (selected) actions.email(selected.id, email).catch((e: Error) => actions.notify(e.message));
        }}
        onText={setText}
        onAttachments={setAttachments}
        onSend={send}
        onTyping={() => {
          if (selectedId) socketRef.current?.emit('support_typing', selectedId);
        }}
      />

      <CreateUserDialog open={createUserOpen} onClose={() => setCreateUserOpen(false)} />
      <Snackbar
        open={Boolean(actions.notice)}
        autoHideDuration={4000}
        onClose={actions.clearNotice}
        message={actions.notice}
        data-testid="live-chat-notice"
      />
    </Box>
  );
}
