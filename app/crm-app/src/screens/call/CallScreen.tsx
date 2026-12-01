import { useCallback, useEffect, useMemo, useState } from 'react';
import { ScrollView } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import {
  useFocusEffect,
  useNavigation,
  useRoute,
  type NavigationProp,
  type RouteProp,
} from '@react-navigation/native';
import { Text, YStack, useTheme } from 'tamagui';
import { fireAndForget, logs } from '@duncit/logs';

import { DuncitButton } from '@/components/DuncitButton';
import type { CallLead } from '@/features/calls/callLine';
import { useCallStore } from '@/features/calls/callStore';
import { useCallLine } from '@/features/calls/useCallLine';
import { CrmAppCallSetupDocument } from '@/graphql/call';
import { useGqlQuery } from '@/hooks/useGqlQuery';
import { useTranslation } from '@/hooks/useTranslation';
import type { AppStackParamList } from '@/navigation/types';
import { TabAlert } from '@/screens/lead/tabs/TabAlert';
import { dialNumber } from '@/services/dialer';
import { CallSetupSection } from './CallSetupSection';
import { LiveCallSection } from './LiveCallSection';

const SCOPE = 'crm-app/CallScreen';

/** While this screen is in front, the minimised call bar is not drawn under it. */
function useCallOnScreen() {
  const [screen] = useState(() => Symbol('call-screen'));
  useFocusEffect(
    useCallback(() => {
      const { setScreen, clearScreen } = useCallStore.getState();
      setScreen(screen);
      return () => clearScreen(screen);
    }, [screen]),
  );
}

/**
 * A call on the CRM call line — the portal's call window on a phone: set up,
 * live (status, Mute / Hold / End, transcript) and ended. Leaving while the
 * call is live minimises it to the bar under every screen; opened for someone
 * else during a call, it shows the call the agent is on and says so.
 */
export function CallScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const navigation = useNavigation<NavigationProp<AppStackParamList>>();
  const { params } = useRoute<RouteProp<AppStackParamList, 'Call'>>();
  const asked: CallLead = useMemo(
    () => ({
      to: params.to,
      kind: params.kind,
      leadId: params.id,
      leadName: params.leadName,
      contactName: params.contactName,
    }),
    [params],
  );
  const call = useCallLine(asked, t('crm.call.callFailed'));
  const { lead } = call;
  useCallOnScreen();
  const setup = useGqlQuery(
    CrmAppCallSetupDocument,
    {},
    { fallbackError: t('crmApp.common.loadFailed') },
  );
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    navigation.setOptions({ title: t('crm.call.title', { vars: { name: lead.leadName } }) });
  }, [navigation, lead.leadName, t]);

  const simCall = async () => {
    const result = await dialNumber(lead.to);
    if (result === 'dialer') setNote(t('crmApp.dialer.openedDialer'));
    else if (result === 'unavailable') setNote(t('crmApp.dialer.unavailable'));
    else setNote(null);
  };

  return (
    <YStack flex={1} backgroundColor="$background">
      <ScrollView
        contentContainerStyle={{ padding: 16, gap: 12 }}
        keyboardShouldPersistTaps="handled"
      >
        {call.anotherAsked ? (
          <TabAlert tone="warning" testID="call-another-active">
            {t('crm.call.anotherCallActive')}
          </TabAlert>
        ) : null}
        {call.logId ? (
          <LiveCallSection call={call} setup={setup.data?.crmCallSetup ?? null} to={lead.to} />
        ) : (
          <CallSetupSection
            setup={setup.data?.crmCallSetup ?? null}
            loading={setup.loading}
            setupError={setup.error}
            call={call}
            to={lead.to}
            onSimCall={() => fireAndForget(simCall(), logs.crmApp, SCOPE, 'simCall')}
          />
        )}
        {call.live ? (
          <DuncitButton
            label={t('crm.call.minimize')}
            onPress={() => navigation.goBack()}
            variant="ghost"
            icon={<MaterialIcons name="expand-more" size={20} color={theme.accentText?.val} />}
            fullWidth
            testID="call-minimize"
          />
        ) : null}
        {note ? (
          <Text color="$muted" aria-live="polite">
            {note}
          </Text>
        ) : null}
      </ScrollView>
    </YStack>
  );
}
