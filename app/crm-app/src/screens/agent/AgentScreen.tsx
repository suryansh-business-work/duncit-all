import { Text, YStack } from 'tamagui';
import { fireAndForget, logs } from '@duncit/logs';

import { ChatLayout } from '@/components/mobile/ChatLayout';
import { useAgent } from '@/features/agent/useAgent';
import { useTranslation } from '@/hooks/useTranslation';
import { TabAlert } from '@/screens/lead/tabs/TabAlert';
import { AgentResults } from './AgentResults';
import { ChatBubble } from './ChatBubble';
import { ChatComposer } from './ChatComposer';
import { ChatHeading, ChatSuggestions, ChatThinking } from './ChatParts';

/**
 * More › Agent: the Agent every console offers. It plans from a sentence and
 * creates the pods or clubs, then lists what was made and what was not. The
 * server decides who may have it create; the screen says when this person may
 * only ask, or when there is no AI key.
 */
export function AgentScreen() {
  const { t } = useTranslation();
  const agent = useAgent();
  const send = (text: string) =>
    fireAndForget(agent.send(text), logs.crmApp, 'crm-app/AgentScreen', 'send');
  const empty = agent.turns.length === 0;
  const suggestions = [
    t('shell.agent.suggestion1'),
    t('shell.agent.suggestion2'),
    t('shell.agent.suggestion3'),
  ];

  return (
    <ChatLayout
      composer={
        <ChatComposer
          placeholder={t('shell.agent.placeholder')}
          label={t('shell.a11y.agentMessage')}
          sendLabel={t('shell.agent.send')}
          busy={agent.busy}
          disabled={!agent.isAvailable}
          onSend={send}
          testID="agent-composer"
        />
      }
      testID="agent-chat"
    >
      <ChatHeading
        text={t('shell.agent.greeting')}
        restartLabel={t('shell.agent.restart')}
        canRestart={!empty}
        onRestart={agent.restart}
      />
      {agent.isAvailable ? null : (
        <TabAlert tone="warning" testID="agent-not-configured">
          {t('shell.agent.notConfigured')}
        </TabAlert>
      )}
      {agent.isAvailable && !agent.canAct ? (
        <TabAlert tone="info" testID="agent-read-only">
          {t('shell.agent.readOnly')}
        </TabAlert>
      ) : null}
      {empty && agent.isAvailable ? (
        <>
          <ChatSuggestions
            title={t('shell.agent.tryAsking')}
            suggestions={suggestions}
            onPick={send}
            testID="agent-suggestion"
          />
          <Text color="$muted" fontSize="$2">
            {t('shell.agent.capNote')}
          </Text>
        </>
      ) : null}
      <YStack gap="$3" role="log" aria-live="polite" testID="agent-thread">
        {agent.turns.map((turn) => (
          <ChatBubble key={turn.id} mine={turn.mine} testID={`agent-turn-${turn.id}`}>
            {turn.mine ? (
              turn.content
            ) : (
              <>
                {/* Plain text: it describes rows that now exist, a record rather than prose. */}
                <Text selectable>{turn.content}</Text>
                <AgentResults items={turn.reply?.items ?? []} />
              </>
            )}
          </ChatBubble>
        ))}
      </YStack>
      {agent.busy ? <ChatThinking label={t('shell.agent.thinking')} /> : null}
      {agent.failed ? (
        <TabAlert tone="danger" onClose={agent.dismissError} testID="agent-error">
          {t('shell.agent.answerError')}
        </TabAlert>
      ) : null}
    </ChatLayout>
  );
}
