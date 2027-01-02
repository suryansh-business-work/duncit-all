import { Text, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';

import { DuncitButton } from '@/components/DuncitButton';
import { SurfaceCard } from '@/components/SurfaceCard';
import { useStudioCopy } from '@/studio/i18n/useStudioCopy';

import { DEVICE_ROLE_COPY } from '@/venueSmart/devices/deviceRoles';
import { FactRow } from './FactRow';
import type { PairingPreview } from './pairing';
import { PairingNoteLine } from './PairingNoteLine';
import type { Pairing } from './usePairing';

/** Step two: the venue, the job and the name this code joins, then Join or Decline. */
export function PairReviewStep({
  preview,
  pairing,
}: Readonly<{ preview: PairingPreview; pairing: Pairing }>) {
  const { t } = useStudioCopy();
  const role = DEVICE_ROLE_COPY[preview.role];
  const busy = pairing.busy !== null;
  return (
    <SurfaceCard testID="pair-review-step" gap={spacing.lg}>
      <YStack gap={spacing.xs}>
        <Text role="heading" fontSize={22} fontWeight="700" color="$color">
          {t('venueSmart.device.pair.reviewTitle')}
        </Text>
        <Text fontSize={15} color="$muted">
          {t('venueSmart.device.pair.reviewLead')}
        </Text>
      </YStack>
      <YStack>
        <FactRow
          testID="pair-review-venue"
          icon="storefront"
          label={t('venueSmart.device.pair.venue')}
          value={preview.venue_name}
          detail={preview.location}
        />
        <FactRow
          testID="pair-review-job"
          icon={role.icon}
          label={t('venueSmart.device.pair.job')}
          value={t(role.labelKey)}
          detail={t(role.hintKey)}
        />
        <FactRow
          testID="pair-review-name"
          icon="badge"
          label={t('venueSmart.device.pair.name')}
          value={preview.device_name}
        />
      </YStack>
      <PairingNoteLine note={pairing.note} />
      <DuncitButton
        testID="pair-review-join"
        label={t('venueSmart.device.pair.join')}
        size="lg"
        fullWidth
        loading={pairing.busy === 'join'}
        disabled={busy}
        onPress={pairing.join}
      />
      <DuncitButton
        testID="pair-review-decline"
        label={t('venueSmart.device.pair.decline')}
        variant="outline"
        tone="danger"
        size="lg"
        fullWidth
        loading={pairing.busy === 'decline'}
        disabled={busy}
        onPress={pairing.decline}
      />
      <DuncitButton
        testID="pair-review-change"
        label={t('venueSmart.device.pair.changeCode')}
        variant="ghost"
        tone="neutral"
        fullWidth
        disabled={busy}
        onPress={pairing.changeCode}
      />
    </SurfaceCard>
  );
}
