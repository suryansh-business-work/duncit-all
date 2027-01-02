import { useState } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';
import type { HostVenueRequestUpdate } from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import { VenueRequestReach } from '@/components/host-manage/HostPodsSection/VenueRequestReach';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

import { HostQuickResubmit } from './HostQuickResubmit';

interface Props {
  podId: string;
  update: HostVenueRequestUpdate | null;
  /** The venue on the pod: left out of the picker unless the request only ran out of time. */
  venueId: string;
  /** The new request went out. */
  onSent: () => void;
}

/**
 * What a host can do beside answering the venue: send the pod to a different
 * venue in fast mode, or reach the venue (its chat and contact card, which the
 * venue chat already shows a host). Shared by the home card and the slot
 * request screen. mWeb twin: HostRequestActions.
 */
export function HostRequestActions({ podId, update, venueId, onSent }: Readonly<Props>) {
  const { t } = useTranslation();
  const { onPrimary } = useThemeColors();
  const [picking, setPicking] = useState(false);
  return (
    <YStack gap={spacing.sm} testID="host-request-actions">
      <DuncitButton
        testID="host-request-choose-venue"
        fullWidth
        label={t('mweb.hostRequestToast.chooseVenue')}
        icon={<MaterialIcons name="storefront" size={18} color={onPrimary} />}
        onPress={() => setPicking(true)}
      />
      <VenueRequestReach podId={podId} />
      {picking ? (
        <HostQuickResubmit
          podId={podId}
          update={update}
          excludeVenueId={update?.kind === 'EXPIRED' ? undefined : venueId}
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
