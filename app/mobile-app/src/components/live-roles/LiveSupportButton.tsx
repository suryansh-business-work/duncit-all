import { radii } from '@duncit/auth-tokens';
import { SUPPORT_FLAGS } from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import { useFeatureFlag } from '@/hooks/useFeatureFlag';
import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  onPress: () => void;
  labelKey?: string;
  /** Filled where it is the page's one action; outlined beside another. */
  variant?: 'solid' | 'outline';
}

/**
 * Opens the support ticket form with this pod already attached. Like the pod
 * page's own door, it goes while ticket creation is switched off.
 */
export function LiveSupportButton({
  onPress,
  labelKey = 'mweb.liveRoles.raiseTicket',
  variant = 'solid',
}: Readonly<Props>) {
  const { t } = useTranslation();
  const open = useFeatureFlag(SUPPORT_FLAGS.TICKET_OPEN, true);
  if (!open) return null;
  return (
    <DuncitButton
      testID="live-support"
      label={t(labelKey)}
      variant={variant}
      tone={variant === 'solid' ? 'primary' : 'neutral'}
      size="lg"
      radius={radii.lg}
      fullWidth
      onPress={onPress}
    />
  );
}
