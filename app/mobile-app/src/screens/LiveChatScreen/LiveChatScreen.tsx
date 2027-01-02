import { useEffect, useRef, useState } from 'react';
import {
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  ScrollView as RNScrollView,
} from 'react-native';
import { Text, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';
import { SUPPORT_FLAGS } from '@duncit/utils';

import { StackScreen } from '@/components/StackScreen';
import { withSupportFlag } from '@/components/support/withSupportFlag';
import { SupportChatComposer } from '@/components/support-chat/SupportChatComposer';
import { JumpToLatestButton } from '@/components/support-chat/JumpToLatestButton';
import { useSupportChat } from '@/hooks/useSupportChat';
import { useAppSettings } from '@/hooks/useAppSettings';
import { canReopen } from '@/utils/support-chat';
import { formatDateTime } from '@/utils/date-format';
import { ChatBody } from './ChatBody';
import { LiveChatHeader } from './LiveChatHeader';
import { ClosedNote } from './ClosedNote';
import { ChatModals } from './ChatModals';
import { useLiveChatActions } from './useLiveChatActions';
import { useChatAttachments } from './useChatAttachments';
import { fireAndForget } from '@/utils/fire-and-forget';
import { useTranslation } from '@/hooks/useTranslation';

/** Live chat — real-time support with AI-first replies, read receipts, resolve/
 * reopen, feedback, attachments and transcript export. mWeb twin of the chat. */
function LiveChatContent() {
  const { t } = useTranslation();
  const chat = useSupportChat();
  const {
    session,
    messages,
    isLoading,
    error,
    typing,
    aiThinking,
    retry,
    uploadAttachment,
    emitTyping,
    history,
  } = chat;
  const { timeZone } = useAppSettings();
  const [showJump, setShowJump] = useState(false);
  // Files picked and uploaded but not yet sent — previewed in the composer so the
  // user can remove one before sending (they go out with the next message).
  const [attachments, setAttachments] = useState<string[]>([]);
  const scrollRef = useRef<RNScrollView>(null);
  // Pinned (near the bottom) means the thread should auto-follow new messages;
  // once the user scrolls up we stop force-scrolling so the jump button works.
  const pinnedRef = useRef(true);

  /* istanbul ignore next -- native autoscroll; method absent under the test renderer */
  const scrollToEnd = (animated: boolean) => scrollRef.current?.scrollToEnd({ animated });
  /* istanbul ignore next -- fired by native layout, not by the test renderer */
  const handleContentSizeChange = () => {
    if (pinnedRef.current) scrollToEnd(false);
  };
  const jumpToLatest = () => {
    pinnedRef.current = true;
    scrollToEnd(true);
  };

  const a = useLiveChatActions(chat, scrollToEnd);
  const { busy, setBusy, sendError, setSendError, submit } = a;

  const closed = session?.status === 'CLOSED';
  const reopenAllowed = a.reopenOn && closed && canReopen(session?.reopen_deadline);
  const reopenDeadlineLabel = session?.reopen_deadline
    ? formatDateTime(session.reopen_deadline)
    : '';

  // Auto-open the feedback form once a chat is resolved and not yet rated (B8).
  const needsFeedback = a.ratingOn && closed && session?.rating == null;
  const openFeedback = a.feedback.setOpen;
  useEffect(() => {
    if (needsFeedback) openFeedback(true);
  }, [needsFeedback, openFeedback]);

  const { attach, attachDocument } = useChatAttachments({
    uploadAttachment,
    onStage: (url: string) => setAttachments((prev) => [...prev, url].slice(0, 5)),
    setBusy,
    setSendError,
  });

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentSize, layoutMeasurement, contentOffset } = e.nativeEvent;
    const distance = contentSize.height - layoutMeasurement.height - contentOffset.y;
    pinnedRef.current = distance <= 80;
    setShowJump(distance > 160);
    history.onScroll(e);
  };

  const onSendText = (text: string) => {
    pinnedRef.current = true;
    fireAndForget(submit(text, attachments));
    setAttachments([]);
  };

  const headerActions = session ? (
    <LiveChatHeader
      actions={a}
      closed={!!closed}
      reopenAllowed={!!reopenAllowed}
      sessionId={session.id}
      onMuteError={setSendError}
    />
  ) : undefined;

  return (
    <StackScreen
      title={t('mweb.common.chatWithUs')}
      testID="live-chat-screen"
      right={headerActions}
    >
      {/* StackScreen already lifts its content clear of the keyboard. A second
          KeyboardScreen here doubled that lift and floated the composer a whole
          keyboard's height above the keyboard. */}
      <YStack flex={1}>
        {session?.ticket_no ? (
          <Text
            testID="chat-ticket-no"
            fontSize={12}
            color="$muted"
            paddingHorizontal={spacing.screen}
            paddingTop={8}
          >
            {session.ticket_no} · {closed ? 'Resolved' : 'Open'}
          </Text>
        ) : null}

        <ChatBody
          ref={scrollRef}
          history={history}
          isLoading={isLoading}
          error={error}
          messages={messages}
          session={session}
          timeZone={timeZone}
          typing={typing}
          aiThinking={aiThinking}
          onRetry={(m) => {
            retry(m);
          }}
          onScroll={onScroll}
          onContentSizeChange={handleContentSizeChange}
        />

        {showJump ? (
          <JumpToLatestButton testID="chat-jump-bottom" bottom={84} onPress={jumpToLatest} />
        ) : null}

        {sendError ? (
          <Text
            testID="support-chat-send-error"
            role="alert"
            color="$danger"
            fontSize={12}
            paddingHorizontal={spacing.screen}
          >
            {sendError}
          </Text>
        ) : null}

        {closed ? (
          <ClosedNote reopenAllowed={!!reopenAllowed} deadlineLabel={reopenDeadlineLabel} />
        ) : null}

        <SupportChatComposer
          busy={busy}
          locked={!!closed}
          attachments={attachments}
          onRemoveAttachment={(url) => setAttachments((prev) => prev.filter((u) => u !== url))}
          onSendText={onSendText}
          onAttach={() => fireAndForget(attach())}
          onAttachDocument={() => fireAndForget(attachDocument())}
          onTyping={emitTyping}
        />
      </YStack>

      <ChatModals
        actions={a}
        rating={session?.rating}
        feedbackComment={session?.feedback_comment}
        reopenDeadlineLabel={reopenDeadlineLabel}
      />
    </StackScreen>
  );
}

export const LiveChatScreen = withSupportFlag(LiveChatContent, SUPPORT_FLAGS.LIVE_CHAT, {
  title: (t) => t('mweb.common.chatWithUs'),
  testID: 'live-chat-screen',
});
