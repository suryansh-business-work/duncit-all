import { MaterialIcons } from '@expo/vector-icons';
import { SUPPORT_FLAGS } from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import { useFeatureFlag } from '@/hooks/useFeatureFlag';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

/**
 * Opens the support ticket form with this pod already attached. Like the pod
 * page's own door, it goes while ticket creation is switched off.
 */
export function LiveSupportButton({
  onPress,
  labelKey = 'mweb.liveRoles.raiseTicket',
}: Readonly<{ onPress: () => void; labelKey?: string }>) {
  const { t } = useTranslation();
  const { primary } = useThemeColors();
  const open = useFeatureFlag(SUPPORT_FLAGS.TICKET_OPEN, true);
  if (!open) return null;
  return (
    <DuncitButton
      testID="live-support"
      label={t(labelKey)}
      variant="outline"
      fullWidth
      icon={<MaterialIcons name="support-agent" size={18} color={primary} />}
      onPress={onPress}
    />
  );
}
