import { useLayoutEffect } from 'react';
import {
  useNavigation,
  useRoute,
  type NavigationProp,
  type RouteProp,
} from '@react-navigation/native';
import { YStack } from 'tamagui';
import { fireAndForget, logs } from '@duncit/logs';

import { ChatLayout } from '@/components/mobile/ChatLayout';
import { StateView } from '@/components/StateView';
import { botCopy, type BotCopy } from '@/features/agent/botCopy';
import { useAskBot } from '@/features/agent/useAskBot';
import { useTranslation } from '@/hooks/useTranslation';
import type { AppStackParamList } from '@/navigation/types';
import { TabAlert } from '@/screens/lead/tabs/TabAlert';
import { AnswerLinks } from './AnswerLinks';
import { AnswerText } from './AnswerText';
import { ChatBubble } from './ChatBubble';
import { ChatComposer } from './ChatComposer';
import { ChatHeading, ChatSuggestions, ChatThinking } from './ChatParts';

/** The conversation with one bot: its greeting, what to ask, each answer with its links. Nothing is kept. */
function BotChat({ botKey, copy }: Readonly<{ botKey: string; copy: BotCopy }>) {
  const { t } = useTranslation();
  const bot = useAskBot(botKey);
  const send = (text: string) =>
    fireAndForget(bot.send(text), logs.crmApp, 'crm-app/AskBotScreen', 'send');
  const empty = bot.turns.length === 0;

  return (
    <ChatLayout
      composer={
        <ChatComposer
          placeholder={t('shell.askBot.placeholder')}
          label={t('shell.askBot.placeholder')}
          sendLabel={t('shell.askBot.send')}
          busy={bot.busy}
          onSend={send}
          testID="ask-bot-composer"
        />
      }
      testID="ask-bot-chat"
    >
      <ChatHeading
        text={copy.greeting}
        restartLabel={t('shell.askBot.restart')}
        canRestart={!empty}
        onRestart={bot.restart}
      />
      {empty ? (
        <ChatSuggestions
          title={t('shell.askBot.tryAsking')}
          suggestions={copy.starters}
          onPick={send}
          testID="ask-bot-starter"
        />
      ) : null}
      <YStack gap="$3" role="log" aria-live="polite" testID="ask-bot-thread">
        {bot.turns.map((turn) => (
          <ChatBubble key={turn.id} mine={turn.mine} testID={`ask-bot-turn-${turn.id}`}>
            {turn.mine ? (
              turn.content
            ) : (
              <>
                <AnswerText text={turn.content} />
                <AnswerLinks links={turn.reply?.links ?? []} />
              </>
            )}
          </ChatBubble>
        ))}
      </YStack>
      {bot.busy ? (
        <ChatThinking label={t('shell.askBot.thinking')} />
      ) : (
        <ChatSuggestions
          title={t('shell.askBot.thenAsk')}
          suggestions={bot.followups}
          onPick={send}
          testID="ask-bot-followup"
        />
      )}
      {bot.failed ? (
        <TabAlert tone="danger" onClose={bot.dismissError} testID="ask-bot-error">
          {t('shell.askBot.answerError')}
        </TabAlert>
      ) : null}
    </ChatLayout>
  );
}

/** More › Ask Bot › one bot, titled with its name. */
export function AskBotScreen() {
  const { t } = useTranslation();
  const navigation = useNavigation<NavigationProp<AppStackParamList>>();
  const { params } = useRoute<RouteProp<AppStackParamList, 'AskBot'>>();
  const copy = botCopy(t, params.bot);
  const name = copy?.name ?? t('shell.askBot.title');
  useLayoutEffect(() => navigation.setOptions({ title: name }), [navigation, name]);

  // A bot this app has no words for (an old link): say so instead of an empty chat.
  if (!copy) return <StateView error={t('shell.askBot.unavailable')} />;
  return <BotChat botKey={params.bot} copy={copy} />;
}
