import { useState } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';

import { DuncitButton } from '@/components/DuncitButton';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

import { HostQuickResubmit } from './HostQuickResubmit';

interface Props {
  podId: string;
  /** Opens the venue's details to correct, or another of the host's venues. */
  onFix: () => void;
  /** The pod went to a Duncit venue instead. */
  onSent: () => void;
}

/** The two ways on from a rejected own venue. mWeb twin: OwnVenueNextSteps. */
export function OwnVenueNextSteps({ podId, onFix, onSent }: Readonly<Props>) {
  const { t } = useTranslation();
  const { onPrimary } = useThemeColors();
  const [picking, setPicking] = useState(false);
  return (
    <YStack gap={spacing.sm} testID="own-venue-next-steps">
      <DuncitButton
        testID="own-venue-fix"
        fullWidth
        label={t('mweb.hostVenue.fixAndResend')}
        icon={<MaterialIcons name="edit-location-alt" size={18} color={onPrimary} />}
        onPress={onFix}
      />
      <DuncitButton
        testID="own-venue-use-duncit"
        variant="outline"
        tone="neutral"
        fullWidth
        label={t('mweb.hostVenue.useDuncit')}
        onPress={() => setPicking(true)}
      />
      {picking ? (
        <HostQuickResubmit
          podId={podId}
          update={null}
          note={t('mweb.hostVenue.useDuncitHint')}
          onClose={() => setPicking(false)}
          onSent={() => {
            setPicking(false);
            onSent();
          }}
        />
      ) : null}
    </YStack>
  );
}
