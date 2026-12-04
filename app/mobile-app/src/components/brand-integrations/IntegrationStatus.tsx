import { Text, XStack, YStack } from 'tamagui';

import { ToneChip } from '@/components/brand-orders/ToneChip';
import { BrandIntegrationProvider } from '@/generated/graphql/graphql';
import type { PartnerIntegration } from '@/hooks/useBrandIntegrations';
import { useDateFormat } from '@/hooks/useDateFormat';
import { useTranslation } from '@/hooks/useTranslation';

type Status = PartnerIntegration['status'];

/**
 * Connected / Not connected / Not set up, Razorpay's live-or-test mode, the
 * sandbox marker and when it was last checked. RN twin of the Partner app's
 * IntegrationChips.
 */
export function IntegrationChips({ status }: Readonly<{ status: Status }>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  if (!status.configured) {
    return (
      <ToneChip
        label={t('partners.brandWizard.integration.notConfigured')}
        tone="neutral"
        testID="integration-chip-state"
      />
    );
  }
  return (
    <YStack gap={4}>
      <XStack gap={6} flexWrap="wrap">
        <ToneChip
          label={t(
            status.connected
              ? 'partners.brandWizard.integration.connected'
              : 'partners.brandWizard.integration.notConnected',
          )}
          tone={status.connected ? 'done' : 'failed'}
          testID="integration-chip-state"
        />
        {status.provider === BrandIntegrationProvider.Razorpay ? (
          <ToneChip
            label={t(
              status.live_mode
                ? 'partners.brandWizard.integration.liveMode'
                : 'partners.brandWizard.integration.testMode',
            )}
            tone={status.live_mode ? 'pending' : 'neutral'}
            testID="integration-chip-mode"
          />
        ) : null}
        {status.sandbox ? (
          <ToneChip
            label={t('partners.brandWizard.integration.sandboxChip')}
            tone="pending"
            testID="integration-chip-sandbox"
          />
        ) : null}
      </XStack>
      {status.checked_at ? (
        <Text fontSize={12} color="$muted">
          {t('partners.brandWizard.integration.checkedAt', {
            vars: { when: formatDateTime(status.checked_at) },
          })}
        </Text>
      ) : null}
    </YStack>
  );
}

/** Why the last check failed, as the vendor answered — the message, then each detail line. */
export function IntegrationResult({
  status,
}: Readonly<{ status: Pick<Status, 'message' | 'details'> }>) {
  return (
    <YStack
      role="alert"
      gap={2}
      padding={10}
      borderRadius="$3"
      backgroundColor="$dangerSoft"
      testID="integration-result"
    >
      <Text fontSize={13} color="$danger">
        {status.message}
      </Text>
      {status.details.map((line) => (
        <Text key={line} fontSize={12} color="$muted">
          {line}
        </Text>
      ))}
    </YStack>
  );
}
