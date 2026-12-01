import { useEffect, useState } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack, useTheme } from 'tamagui';
import { fireAndForget, logs } from '@duncit/logs';

import { DuncitButton } from '@/components/DuncitButton';
import { IconButton } from '@/components/mobile/IconButton';
import { SURFACE } from '@/components/surface';
import { MOBILE } from '@/constants/design';
import { useTranslation } from '@/hooks/useTranslation';
import { readValue, STORAGE_KEYS, writeValue } from '@/services/secure-storage';

const SCOPE = 'crm-app/MoveLeadsIntro';
const DISMISSED = '1';

/**
 * What Move leads is for and how it works, the portal's page intro: the steps
 * fold away, and a card that was closed stays closed on this phone.
 */
export function MoveLeadsIntro() {
  const { t } = useTranslation();
  const theme = useTheme();
  /** Unknown until the stored choice is read, so a closed card never flashes up. */
  const [shown, setShown] = useState(false);
  const [open, setOpen] = useState(true);
  useEffect(() => {
    const read = async () => {
      setShown((await readValue(STORAGE_KEYS.moveLeadsIntro)) !== DISMISSED);
    };
    fireAndForget(read(), logs.crmApp, SCOPE, 'read');
  }, []);
  if (!shown) return null;

  const dismiss = () => {
    setShown(false);
    fireAndForget(
      writeValue(STORAGE_KEYS.moveLeadsIntro, DISMISSED),
      logs.crmApp,
      SCOPE,
      'dismiss',
    );
  };
  const steps = [
    t('crm.moveLeads.introStep1'),
    t('crm.moveLeads.introStep2'),
    t('crm.moveLeads.introStep3'),
  ];
  return (
    <YStack {...SURFACE} gap="$2" testID="move-intro">
      <XStack gap="$2" alignItems="flex-start">
        <MaterialIcons name="info-outline" size={MOBILE.iconSm} color={theme.info?.val} />
        <Text flex={1}>{t('crm.moveLeads.introSummary')}</Text>
        <IconButton
          icon={{ name: 'close' }}
          label={t('ui.guide.dismiss')}
          onPress={dismiss}
          testID="move-intro-dismiss"
        />
      </XStack>
      <XStack alignItems="center" gap="$2">
        <Text flex={1} fontWeight="700" role="heading">
          {t('ui.guide.howThisWorks')}
        </Text>
        <DuncitButton
          label={open ? t('ui.guide.hideSteps') : t('ui.guide.showSteps')}
          onPress={() => setOpen((current) => !current)}
          variant="ghost"
          size="sm"
          testID="move-intro-steps"
        />
      </XStack>
      {open ? (
        <YStack gap="$1" role="list">
          {steps.map((step, index) => (
            <Text key={step} role="listitem" color="$muted">
              {`${index + 1}. ${step}`}
            </Text>
          ))}
        </YStack>
      ) : null}
    </YStack>
  );
}
