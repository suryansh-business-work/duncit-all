import { useNavigation, type NavigationProp } from '@react-navigation/native';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack, useTheme } from 'tamagui';
import { waHealthView } from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import { ToneChip } from '@/components/ToneChip';
import { MOBILE } from '@/constants/design';
import { reasonText } from '@/features/wa/reasonText';
import type { WaOps } from '@/features/wa/useWaOps';
import { useTranslation } from '@/hooks/useTranslation';
import type { AppStackParamList } from '@/navigation/types';

/** How safe it is to send from the linked number now, and what limits it. */
function Health({ ops }: Readonly<{ ops: WaOps }>) {
  const { t } = useTranslation();
  if (!ops.health)
    return <ToneChip label={t('crmWaGen.ops.healthUnknown')} tone="default" testID="wa-health" />;
  const view = waHealthView(ops.health);
  const reasons = ops.reasons.map((code) => reasonText(t, code));
  return (
    <YStack gap="$1" alignItems="flex-start">
      <ToneChip
        label={t('crmWaGen.ops.health', { vars: { health: t(view.labelKey) } })}
        tone={view.tone}
        testID="wa-health"
      />
      <Text color="$muted" fontSize="$2" testID="wa-health-reasons">
        {reasons.length > 0 ? reasons.join(' · ') : t('crmWaGen.ops.healthFine')}
      </Text>
    </YStack>
  );
}

/** The WhatsApp screens' header: the number's health, the sending limits and the gateway logs. */
export function WaOpsBar({ ops }: Readonly<{ ops: WaOps }>) {
  const { t } = useTranslation();
  const theme = useTheme();
  const navigation = useNavigation<NavigationProp<AppStackParamList>>();
  const open = ops.openLogs;
  const logsLabel = open > 0 ? `${t('crmWaGen.ops.logs')} (${open})` : t('crmWaGen.ops.logs');
  return (
    <YStack gap="$2">
      <Health ops={ops} />
      <XStack gap="$2" flexWrap="wrap">
        <DuncitButton
          label={t('crmWaGen.ops.limits')}
          icon={<MaterialIcons name="speed" size={MOBILE.iconSm} color={theme.accentText?.val} />}
          onPress={() => navigation.navigate('WaSafety')}
          variant="outline"
          size="sm"
          testID="wa-limits"
        />
        <DuncitButton
          label={logsLabel}
          accessibilityLabel={
            open > 0 ? t('crmWaGen.ops.logsOpen', { count: open }) : t('crmWaGen.ops.logs')
          }
          icon={
            <MaterialIcons
              name="list-alt"
              size={MOBILE.iconSm}
              color={ops.openErrors > 0 ? theme.danger?.val : theme.accentText?.val}
            />
          }
          onPress={() => navigation.navigate('WaLogs')}
          variant="outline"
          tone={ops.openErrors > 0 ? 'danger' : 'primary'}
          size="sm"
          testID="wa-logs"
        />
      </XStack>
    </YStack>
  );
}
