import { useNavigation, type NavigationProp } from '@react-navigation/native';
import { Text } from 'tamagui';
import { waNoneConnected } from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import type { WaAccount } from '@/features/wa/types';
import { useTranslation } from '@/hooks/useTranslation';
import type { AppStackParamList } from '@/navigation/types';
import { TabAlert } from '@/screens/lead/tabs/TabAlert';

function Help() {
  const { t } = useTranslation();
  const navigation = useNavigation<NavigationProp<AppStackParamList>>();
  const steps = [
    t('crmWaGen.connectHelp.step1'),
    t('crmWaGen.connectHelp.step2'),
    t('crmWaGen.connectHelp.step3'),
    t('crmWaGen.connectHelp.step4'),
  ];
  return (
    <TabAlert tone="warning" testID="wa-connect-help">
      <Text color="$warning" fontWeight="800">
        {t('crmWaGen.connectHelp.title')}
      </Text>
      <Text>{t('crmWaGen.connectHelp.body')}</Text>
      {steps.map((step, index) => (
        <Text key={step}>{`${index + 1}. ${step}`}</Text>
      ))}
      <DuncitButton
        label={t('crmWaGen.connectHelp.open')}
        onPress={() => navigation.navigate('WhatsAppGenerator')}
        size="sm"
        testID="wa-connect-open"
      />
    </TabAlert>
  );
}

/** While no WhatsApp number is connected: what that means, the steps to connect one, and the way there. */
export function WaConnectHelp({ accounts }: Readonly<{ accounts: readonly WaAccount[] }>) {
  return waNoneConnected(accounts) ? <Help /> : null;
}
