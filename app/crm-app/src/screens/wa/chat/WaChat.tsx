import { useState } from 'react';
import { FlatList, KeyboardAvoidingView, View } from 'react-native';
import { Text, XStack, YStack } from 'tamagui';
import { fireAndForget, logs } from '@duncit/logs';

import { DuncitButton } from '@/components/DuncitButton';
import { FilterChips } from '@/components/mobile/FilterChips';
import { useKeyboardOffset } from '@/components/mobile/useKeyboardOffset';
import { StateView } from '@/components/StateView';
import { MOBILE } from '@/constants/design';
import { messageAccount } from '@/features/wa/accounts';
import { useWaAccountList } from '@/features/wa/useWaAccountList';
import { useWaAction } from '@/features/wa/useWaAction';
import { useWaChat, type WaChatScope } from '@/features/wa/useWaChat';
import { WaMessageForm, type WaMessageValues } from '@/forms/wa-message';
import { CrmAppWaSendMessageDocument } from '@/graphql/waOps';
import { useTranslation } from '@/hooks/useTranslation';
import { TabAlert } from '@/screens/lead/tabs/TabAlert';
import { gqlRequest } from '@/services/graphql.client';
import { haptics } from '@/services/haptics';
import { WaAccountSelect } from '../WaAccountSelect';
import { WaConnectHelp } from '../WaConnectHelp';
import { WaBubble } from './WaBubble';

const SCOPE = 'crm-app/WaChat';

interface Props {
  phone: string;
  name: string;
  /** The lead with this number; enables Write with AI. */
  leadId?: string;
  /** Why the person cannot be written to; turns the composer off. */
  blockedReason?: string | null;
  /** Text to start the composer from. */
  initialText?: string;
}

/** One person's WhatsApp: direct chat with a composer, and what they wrote in shared groups. */
export function WaChat({ phone, name, leadId, blockedReason, initialText }: Readonly<Props>) {
  const { t } = useTranslation();
  const { frameRef, offset, onLayout } = useKeyboardOffset();
  const chat = useWaChat(phone);
  const { run, busy, error } = useWaAction('WaChat');
  const accounts = useWaAccountList();
  const [accountId, setAccountId] = useState<string | null>(null);
  const direct = chat.scope === 'DIRECT';

  const send = (values: WaMessageValues) =>
    run('send', async () => {
      const { waSendMessage } = await gqlRequest(CrmAppWaSendMessageDocument, {
        input: {
          phone,
          ...(accountId ? { account_id: accountId } : {}),
          kind: values.kind,
          text: values.text || null,
          media_url: values.media_url || null,
          file_name: values.file_name || null,
          mime_type: values.mime_type || null,
        },
      });
      await chat.refresh();
      if (waSendMessage.status === 'FAILED')
        throw new Error(waSendMessage.error || t('crmWaGen.compose.notSent'));
      haptics.success();
      chat.setStatus(t('crmWaGen.compose.sent'));
    });

  return (
    <KeyboardAvoidingView behavior="padding" keyboardVerticalOffset={offset} style={{ flex: 1 }}>
      <View ref={frameRef} style={{ flex: 1 }} onLayout={onLayout} testID="wa-chat">
        <YStack gap="$2" paddingVertical="$2">
          <FilterChips<WaChatScope>
            options={[
              { key: 'DIRECT', label: t('crmWaGen.chat.direct') },
              { key: 'GROUPS', label: t('crmWaGen.chat.groups') },
            ]}
            value={chat.scope}
            onChange={chat.setScope}
            label={t('crmWaGen.chat.scopeLabel')}
            testID="wa-chat-scope"
          />
          <XStack alignItems="center" gap="$2" paddingHorizontal={MOBILE.gutter}>
            <Text flex={1} color="$muted" fontSize="$2" role="status" aria-live="polite">
              {chat.status ?? ''}
            </Text>
            <DuncitButton
              label={t('crmWaGen.chat.refresh')}
              onPress={() => fireAndForget(chat.sync(), logs.crmApp, SCOPE, 'sync')}
              variant="ghost"
              size="sm"
              loading={chat.syncing}
              testID="wa-chat-sync"
            />
          </XStack>
          {chat.syncError ? (
            <TabAlert tone="danger" testID="wa-chat-error">
              {chat.syncError}
            </TabAlert>
          ) : null}
        </YStack>
        <FlatList
          // Newest at the bottom, where the composer is; older messages load at the top.
          inverted={chat.messages.length > 0}
          data={chat.messages}
          keyExtractor={(message) => message.id}
          style={{ flex: 1 }}
          contentContainerStyle={{ padding: MOBILE.gutter, gap: 8 }}
          keyboardShouldPersistTaps="handled"
          accessibilityLabel={t('crmWaGen.chat.title', { vars: { name } })}
          onEndReached={chat.loadOlder}
          onEndReachedThreshold={0.3}
          renderItem={({ item }) => (
            <WaBubble
              message={item}
              name={name}
              account={messageAccount(item.account_phone, accounts)}
            />
          )}
          // Scrolls with the messages, so it never squeezes them on a small phone.
          ListHeaderComponent={<WaConnectHelp accounts={accounts} />}
          ListEmptyComponent={
            <StateView
              loading={chat.loading}
              error={chat.error}
              empty={direct ? t('crmWaGen.chat.emptyDirect') : t('crmWaGen.chat.emptyGroups')}
              emptyIcon="chat"
              onRetry={chat.refresh}
            />
          }
          ListFooterComponent={
            chat.hasOlder ? (
              <DuncitButton
                label={t('crmWaGen.chat.older')}
                onPress={chat.loadOlder}
                variant="ghost"
                size="sm"
                loading={chat.loading}
                testID="wa-chat-older"
              />
            ) : null
          }
          testID="wa-chat-list"
        />
        <YStack
          backgroundColor="$surface"
          borderTopWidth={1}
          borderColor="$borderColor"
          paddingHorizontal="$3"
          paddingVertical="$2"
          gap="$2"
        >
          {direct && blockedReason ? (
            <TabAlert tone="warning" testID="wa-chat-blocked">
              {t('crmWaGen.compose.blocked', { vars: { reason: blockedReason } })}
            </TabAlert>
          ) : null}
          {direct ? (
            <>
              <WaAccountSelect
                label={t('crmWaGen.accounts.sendFrom')}
                accounts={accounts}
                value={accountId}
                anyLabel={t('crmWaGen.accounts.sendFromAuto')}
                onChange={setAccountId}
                testID="wa-chat-from"
              />
              <WaMessageForm
                disabled={Boolean(blockedReason)}
                sending={busy === 'send'}
                error={error}
                leadId={leadId}
                initialText={initialText}
                onSubmit={send}
              />
            </>
          ) : (
            <Text color="$muted" fontSize="$2">
              {t('crmWaGen.chat.groupsHint')}
            </Text>
          )}
        </YStack>
      </View>
    </KeyboardAvoidingView>
  );
}
