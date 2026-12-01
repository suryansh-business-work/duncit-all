import { useState } from 'react';
import { Linking } from 'react-native';
import { useNavigation, type NavigationProp } from '@react-navigation/native';
import { Text, YStack } from 'tamagui';
import { fireAndForget, logs } from '@duncit/logs';

import type { IconName } from '@/components/mobile/EmptyState';
import { ListRow } from '@/components/mobile/ListRow';
import { ListSection } from '@/components/mobile/ListSection';
import { answerTarget, type AnswerTarget } from '@/features/agent/answerLink';
import type { AskBotLink } from '@/features/agent/useAskBot';
import { useTranslation } from '@/hooks/useTranslation';
import type { Translate } from '@/i18n/fallback';
import type { AppStackParamList } from '@/navigation/types';

const SCOPE = 'crm-app/AnswerLinks';

const ICON: Record<AnswerTarget['type'], IconName> = {
  noAccess: 'lock-outline',
  noAddress: 'phone-iphone',
  screen: 'arrow-forward',
  browser: 'open-in-new',
};

/** The line under a link: which console it is in, and how it opens or why it cannot. */
function caption(t: Translate, link: AskBotLink, type: AnswerTarget['type']): string {
  const where = `${link.surface_name} · ${link.path}`;
  switch (type) {
    case 'noAccess':
      return `${link.surface_name} · ${t('shell.askBot.noAccess')}. ${t('crmApp.askBot.noAccessHint')}`;
    case 'noAddress':
      return `${link.surface_name} · ${t('shell.askBot.noLocalAddress')}`;
    case 'screen':
      return `${where}. ${t('crmApp.askBot.inThisApp')}`;
    default:
      return `${where}. ${t('crmApp.askBot.inBrowser')}`;
  }
}

/**
 * The places an answer points to. A CRM page opens its screen in this app;
 * another console opens in the browser, saying which one it is; one the person
 * cannot open says so and is not a link.
 */
export function AnswerLinks({ links }: Readonly<{ links: readonly AskBotLink[] }>) {
  const { t } = useTranslation();
  const navigation = useNavigation<NavigationProp<AppStackParamList>>();
  const [failed, setFailed] = useState(false);
  if (links.length === 0) return null;

  const openBrowser = async (url: string) => {
    setFailed(false);
    try {
      await Linking.openURL(url);
    } catch (error) {
      logs.crmApp.warn(SCOPE, 'openURL', { error });
      setFailed(true);
    }
  };
  const pressFor = (target: AnswerTarget) => {
    if (target.type === 'screen') return () => target.open(navigation);
    if (target.type === 'browser')
      return () => fireAndForget(openBrowser(target.url), logs.crmApp, SCOPE, 'open');
    return undefined;
  };

  return (
    <YStack gap="$2">
      <ListSection testID="answer-links">
        {links.map((link) => {
          const target = answerTarget(link);
          const line = caption(t, link, target.type);
          return (
            <ListRow
              key={`${link.surface_key}${link.path}`}
              icon={ICON[target.type]}
              title={link.label}
              subtitle={line}
              accessibilityLabel={`${link.label}. ${line}`}
              chevron={target.type === 'screen'}
              onPress={pressFor(target)}
              testID={`answer-link-${link.surface_key}${link.path}`}
            />
          );
        })}
      </ListSection>
      {failed ? (
        <Text color="$danger" role="alert" testID="answer-link-failed">
          {t('crmApp.askBot.openFailed')}
        </Text>
      ) : null}
    </YStack>
  );
}
