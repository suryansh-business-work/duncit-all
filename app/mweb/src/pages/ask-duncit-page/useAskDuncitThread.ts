import { useCallback, useEffect, useRef, useState } from 'react';
import { useApolloClient } from '@apollo/client/react';
import {
  ASK_DUNCIT_RESYNC_MS,
  applyActionEvent,
  applyDelta,
  applyFailure,
  applyFinal,
  applyToolEvent,
  emptyThread,
  loadOlderAskDuncit,
  openAskDuncitThread,
  refreshAskDuncitAction,
  type AskDuncitThreadState,
} from '@duncit/utils';
import { logs } from '@duncit/logs';
import { ASK_DUNCIT_MESSAGE, ASK_DUNCIT_MESSAGES, type Message } from './queries';
import { useAskDuncitSocket } from './useAskDuncitSocket';

/**
 * One conversation's messages: loaded page by page (newest first, older on
 * scroll-up), with the streamed answer folded in by the shared @duncit/utils
 * reducers — the same functions the native screen uses.
 */
export function useAskDuncitThread(conversationId: string | null) {
  const client = useApolloClient();
  const [thread, setThread] = useState<AskDuncitThreadState>(() => emptyThread(conversationId));
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const threadRef = useRef(thread);
  threadRef.current = thread;

  const fetchPage = useCallback(
    async (id: string, before?: string) => {
      const { data } = await client.query<{ askDuncitMessages: { items: Message[]; has_more: boolean } }>({
        query: ASK_DUNCIT_MESSAGES,
        variables: { conversationId: id, before },
        fetchPolicy: 'network-only',
      });
      const page = data?.askDuncitMessages;
      return { items: page?.items ?? [], hasMore: page?.has_more ?? false };
    },
    [client]
  );

  // Switching conversation (or the first send creating one) reloads the thread —
  // unless it is the conversation this screen just created, which is already shown.
  useEffect(
    () =>
      openAskDuncitThread(conversationId, threadRef.current, fetchPage, {
        setThread,
        setLoading,
        setLoadError,
        onError: (error) => logs.mWeb.error('ask-duncit', 'loadThread', { error }),
      }),
    [conversationId, fetchPage]
  );

  const loadOlder = useCallback(
    () =>
      loadOlderAskDuncit(threadRef.current, loading, fetchPage, {
        setThread,
        setLoading,
        onError: (error) => logs.mWeb.error('ask-duncit', 'loadOlder', { error }),
      }),
    [fetchPage, loading]
  );

  const fetchMessage = useCallback(
    async (id: string) => {
      const { data } = await client.query<{ askDuncitMessage: Message }>({ query: ASK_DUNCIT_MESSAGE, variables: { id }, fetchPolicy: 'network-only' });
      return data?.askDuncitMessage;
    },
    [client]
  );

  /** Where a proposal stands on the server now (and the card shows it), or null when unread. */
  const refreshAction = useCallback(
    (actionId: string) =>
      refreshAskDuncitAction(threadRef.current, actionId, fetchMessage, {
        setThread,
        onError: (error) => logs.mWeb.warn('ask-duncit', 'refreshAction', { error }),
      }),
    [fetchMessage]
  );

  /** Re-read the streaming answer from the server — after a reconnect, frames may be missing. */
  const resync = useCallback(async () => {
    const id = threadRef.current.streamingId;
    if (!id) return;
    try {
      const message = await fetchMessage(id);
      if (message && message.status !== 'STREAMING') setThread((prev) => applyFinal(prev, message));
    } catch (error) {
      logs.mWeb.warn('ask-duncit', 'resync', { error });
    }
  }, [fetchMessage]);

  // A frame lost on the way must not leave an answer "typing" for ever.
  const { streamingId } = thread;
  useEffect(() => {
    if (!streamingId) return undefined;
    const timer = setInterval(() => {
      resync().catch(() => undefined);
    }, ASK_DUNCIT_RESYNC_MS);
    return () => clearInterval(timer);
  }, [streamingId, resync]);

  useAskDuncitSocket({
    onDelta: (e) => setThread((prev) => applyDelta(prev, e)),
    onTool: (e) => setThread((prev) => applyToolEvent(prev, e)),
    onAction: (a) => setThread((prev) => applyActionEvent(prev, a)),
    onDone: (m) => setThread((prev) => applyFinal(prev, m)),
    onError: (e) => setThread((prev) => applyFailure(prev, e)),
    onReconnect: () => {
      resync().catch(() => undefined);
    },
  });

  return { thread, setThread, loading, loadError, loadOlder, refreshAction };
}
