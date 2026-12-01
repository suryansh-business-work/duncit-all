import { useMutation } from '@apollo/client/react';
import { useTranslation } from '@duncit/app-settings';
import {
  ANALYSE_SOCIAL_CONVERSATION,
  ASSIGN_SOCIAL_CONVERSATION,
  CREATE_LEAD_FROM_SOCIAL_CONVERSATION,
  DELETE_SOCIAL_MESSAGE,
  MAP_SOCIAL_CONVERSATION,
  REFRESH_SOCIAL_PARTICIPANT,
  SCORE_SOCIAL_CONVERSATION,
  SEND_SOCIAL_CHAT_MESSAGE,
  SET_SOCIAL_AUTO_REPLY,
  SET_SOCIAL_CONVERSATION_STATUS,
  SUGGEST_SOCIAL_MESSAGE,
  UNMAP_SOCIAL_CONVERSATION,
  type SocialChatProfileOutcome,
  type SocialConversationThread,
} from '../dm.queries';
import { askForDraft, runInboxAction } from '../drawer/inboxActions';
import type { MapSocialConversationInput, SendSocialChatMessageInput } from '../../direct-messages/queries';
import type { SocialReplyOptions } from '../../direct-messages/reply-options-form';
import type { SocialInboxStatus } from '../queries';

interface LeadResult {
  lead_id: string;
  merged: boolean;
  thread: SocialConversationThread;
}

interface MapResult {
  social: SocialChatProfileOutcome | null;
  thread: SocialConversationThread;
}

/** What mapping did to the person's profile on the lead; written in full so the translation gate sees each key. */
const MAPPED: Record<SocialChatProfileOutcome, string> = {
  ADDED: 'marketing.chats.mappedAdded',
  ALREADY_THERE: 'marketing.chats.mappedAlready',
  NO_PROFILE: 'marketing.chats.mappedNoProfile',
  NOT_KEPT: 'marketing.chats.mappedNotKept',
  FULL: 'marketing.chats.mappedFull',
};

/**
 * What a person does to one conversation from its chat — the same shape as
 * the comment actions (drawer/inboxActions): each says how it went, hands the
 * thread as the server now has it to `onChanged`, and resolves true when it
 * worked. The server checks the messaging window and permissions.
 */
export function useConversationActions(conversationId: string, onChanged: (thread: SocialConversationThread) => void) {
  const { t } = useTranslation();
  const [assignMut, assignState] = useMutation<{ assignSocialConversation: SocialConversationThread }>(ASSIGN_SOCIAL_CONVERSATION);
  const [statusMut, statusState] = useMutation<{ setSocialConversationStatus: SocialConversationThread }>(SET_SOCIAL_CONVERSATION_STATUS);
  const [sendMut, sendState] = useMutation<{ sendSocialChatMessage: SocialConversationThread }>(SEND_SOCIAL_CHAT_MESSAGE);
  const [deleteMut, deleteState] = useMutation<{ deleteSocialMessage: SocialConversationThread }>(DELETE_SOCIAL_MESSAGE);
  const [scoreMut, scoreState] = useMutation<{ scoreSocialConversation: SocialConversationThread }>(SCORE_SOCIAL_CONVERSATION);
  const [suggestMut, suggestState] = useMutation<{ suggestSocialMessage: { text: string; run_id: string } }>(SUGGEST_SOCIAL_MESSAGE);
  const [analyseMut, analyseState] = useMutation<{ analyseSocialConversation: SocialConversationThread }>(ANALYSE_SOCIAL_CONVERSATION);
  const [refreshMut, refreshState] = useMutation<{ refreshSocialParticipant: SocialConversationThread }>(REFRESH_SOCIAL_PARTICIPANT);
  const [autoReplyMut, autoReplyState] = useMutation<{ setSocialAutoReply: SocialConversationThread }>(SET_SOCIAL_AUTO_REPLY);
  const [mapMut, mapState] = useMutation<{ mapSocialConversation: MapResult }>(MAP_SOCIAL_CONVERSATION);
  const [unmapMut, unmapState] = useMutation<{ unmapSocialConversation: SocialConversationThread }>(UNMAP_SOCIAL_CONVERSATION);
  const [leadMut, leadState] = useMutation<{ createLeadFromSocialConversation: LeadResult }>(CREATE_LEAD_FROM_SOCIAL_CONVERSATION);
  const variables = { id: conversationId };

  return {
    busy: assignState.loading || statusState.loading || sendState.loading || leadState.loading || deleteState.loading,
    scoring: scoreState.loading,
    suggesting: suggestState.loading,
    analysing: analyseState.loading,
    refreshing: refreshState.loading,
    switching: autoReplyState.loading,
    mapping: mapState.loading || unmapState.loading,
    assign: (userId: string | null) =>
      runInboxAction(
        async () => (await assignMut({ variables: { ...variables, user_id: userId } })).data?.assignSocialConversation,
        t('marketing.inbox.assigned'),
        onChanged
      ),
    setStatus: (status: SocialInboxStatus) =>
      runInboxAction(
        async () => (await statusMut({ variables: { ...variables, status } })).data?.setSocialConversationStatus,
        t('marketing.inbox.statusSaved'),
        onChanged
      ),
    send: (content: Omit<SendSocialChatMessageInput, 'conversation_id'>) =>
      runInboxAction(
        async () => (await sendMut({ variables: { input: { ...content, conversation_id: conversationId } } })).data?.sendSocialChatMessage,
        t('marketing.inbox.dmSent'),
        onChanged
      ),
    remove: (messageId: string) =>
      runInboxAction(async () => (await deleteMut({ variables: { id: messageId } })).data?.deleteSocialMessage, t('marketing.chats.messageDeleted'), onChanged),
    score: () => runInboxAction(async () => (await scoreMut({ variables })).data?.scoreSocialConversation, t('marketing.chats.scored'), onChanged),
    analyse: () =>
      runInboxAction(async () => (await analyseMut({ variables })).data?.analyseSocialConversation, t('marketing.chats.sentimentReady'), onChanged),
    refreshPerson: () =>
      runInboxAction(async () => (await refreshMut({ variables })).data?.refreshSocialParticipant, t('marketing.chats.personRefreshed'), onChanged),
    /** Without options it goes by what was chosen before. */
    setAutoReply: (enabled: boolean, options?: SocialReplyOptions) =>
      runInboxAction(
        async () => (await autoReplyMut({ variables: { ...variables, enabled, ...(options ? { options } : {}) } })).data?.setSocialAutoReply,
        enabled ? t('marketing.chats.autoReplyOn') : t('marketing.chats.autoReplyOff'),
        onChanged
      ),
    /** The answer says what became of the person's profile on the lead. */
    map: (input: Omit<MapSocialConversationInput, 'conversation_id'>) =>
      runInboxAction(
        async () => (await mapMut({ variables: { input: { ...input, conversation_id: conversationId } } })).data?.mapSocialConversation,
        (result) => t(result.social ? MAPPED[result.social] : 'marketing.chats.mapped'),
        (result) => onChanged(result.thread)
      ),
    unmap: () => runInboxAction(async () => (await unmapMut({ variables })).data?.unmapSocialConversation, t('marketing.chats.unmapped'), onChanged),
    /** A matched lead is said differently from a new one; either way the conversation now points at it. */
    createLead: () =>
      runInboxAction(
        async () => (await leadMut({ variables })).data?.createLeadFromSocialConversation,
        (result) => (result.merged ? t('marketing.inbox.leadMatched') : t('marketing.inbox.leadCreated')),
        (result) => onChanged(result.thread)
      ),
    suggest: (options: SocialReplyOptions) =>
      askForDraft(async () => (await suggestMut({ variables: { ...variables, options } })).data?.suggestSocialMessage.text, t('marketing.inbox.suggested')),
  };
}
