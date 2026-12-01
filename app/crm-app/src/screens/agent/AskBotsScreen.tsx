import { ScrollView } from 'react-native';
import { useNavigation, type NavigationProp } from '@react-navigation/native';
import type { ResultOf } from '@graphql-typed-document-node/core';
import { Text } from 'tamagui';
import { fireAndForget, logs } from '@duncit/logs';

import { ListRow } from '@/components/mobile/ListRow';
import { ListSection } from '@/components/mobile/ListSection';
import { StateView } from '@/components/StateView';
import { ToneChip } from '@/components/ToneChip';
import { MOBILE } from '@/constants/design';
import { botCopy } from '@/features/agent/botCopy';
import { CrmAppAskBotsDocument } from '@/graphql/agent';
import { useGqlQuery } from '@/hooks/useGqlQuery';
import { useTranslation } from '@/hooks/useTranslation';
import type { Translate } from '@/i18n/fallback';
import type { AppStackParamList } from '@/navigation/types';

type Bot = ResultOf<typeof CrmAppAskBotsDocument>['askBots'][number];

const NO_VARS = {};

/** The row's second line: what the bot does, or why it cannot answer right now. */
function botLine(t: Translate, bot: Bot, description: string): string {
  if (bot.is_available) return description;
  if (bot.unavailable_reason === 'DISABLED') return t('shell.askBot.disabled');
  return t('shell.askBot.notConfigured');
}

/**
 * More › Ask Bot: the bots on offer. Which ones exist comes from the server; a
 * bot that cannot answer is still listed with the reason, as a row that
 * vanished would only look broken.
 */
export function AskBotsScreen() {
  const { t } = useTranslation();
  const navigation = useNavigation<NavigationProp<AppStackParamList>>();
  const query = useGqlQuery(CrmAppAskBotsDocument, NO_VARS);
  const rows = (query.data?.askBots ?? []).flatMap((bot) => {
    const copy = botCopy(t, bot.key);
    return copy ? [{ bot, copy }] : [];
  });

  if (!query.data) {
    return (
      <StateView
        loading={query.loading}
        error={query.error ? t('shell.askBot.loadError') : null}
        onRetry={() =>
          fireAndForget(query.refetch(), logs.crmApp, 'crm-app/AskBotsScreen', 'refetch')
        }
      />
    );
  }
  return (
    <ScrollView contentContainerStyle={{ padding: MOBILE.gutter, gap: 12 }} testID="ask-bots">
      <Text color="$muted">{t('shell.askBot.listSubtitle')}</Text>
      {rows.length > 0 ? (
        <ListSection>
          {rows.map(({ bot, copy }) => (
            <ListRow
              key={bot.key}
              icon="hub"
              title={copy.name}
              subtitle={botLine(t, bot, copy.description)}
              onPress={
                bot.is_available ? () => navigation.navigate('AskBot', { bot: bot.key }) : undefined
              }
              trailing={
                bot.is_available ? undefined : (
                  <ToneChip label={t('shell.askBot.unavailable')} tone="default" />
                )
              }
              testID={`ask-bot-row-${bot.key}`}
            />
          ))}
        </ListSection>
      ) : null}
    </ScrollView>
  );
}
