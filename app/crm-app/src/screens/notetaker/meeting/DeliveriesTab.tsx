import { Text, XStack, YStack } from 'tamagui';
import { fireAndForget, logs } from '@duncit/logs';
import { formatDateTime } from '@duncit/datetime';

import { DuncitButton } from '@/components/DuncitButton';
import { StateView } from '@/components/StateView';
import { ToneChip } from '@/components/ToneChip';
import { deliveryActions, deliveryTone } from '@/features/notetaker/meetingRules';
import { useDeliveries, type DeliveryAction } from '@/features/notetaker/useDeliveries';
import type {
  NotetakerDeliveryChannel,
  NotetakerDeliveryStatus,
} from '@/generated/graphql/graphql';
import { useTranslation } from '@/hooks/useTranslation';
import type { Translate } from '@/i18n/fallback';

const SCOPE = 'crm-app/NotetakerDeliveries';

/** The portal's words for each state of a message (literal keys, so the localization gate sees them). */
const STATUS: Record<NotetakerDeliveryStatus, (t: Translate) => string> = {
  PENDING: (t) => t('notetaker.delivery.status.PENDING'),
  SENDING: (t) => t('notetaker.delivery.status.SENDING'),
  SENT: (t) => t('notetaker.delivery.status.SENT'),
  FAILED: (t) => t('notetaker.delivery.status.FAILED'),
  SKIPPED: (t) => t('notetaker.delivery.status.SKIPPED'),
  CANCELLED: (t) => t('notetaker.delivery.status.CANCELLED'),
};

const CHANNEL: Record<NotetakerDeliveryChannel, (t: Translate) => string> = {
  EMAIL: (t) => t('notetaker.delivery.channelOption.EMAIL'),
  SLACK: (t) => t('notetaker.delivery.channelOption.SLACK'),
  WHATSAPP: (t) => t('notetaker.delivery.channelOption.WHATSAPP'),
};

/** What each button says when it worked. */
const DONE: Record<DeliveryAction, (t: Translate) => string> = {
  retry: (t) => t('notetaker.toast.deliveryRetried'),
  cancel: (t) => t('notetaker.toast.deliveryCancelled'),
};

/** The Deliveries tab: what the console's send rules sent (or will send) to others, with Send again and Cancel. */
export function DeliveriesTab({ meetingId }: Readonly<{ meetingId: string }>) {
  const { t } = useTranslation();
  const deliveries = useDeliveries(meetingId, {
    loadFailed: t('notetaker.common.loadFailed'),
    actionFailed: t('crmApp.common.saveFailed'),
  });
  const { rows } = deliveries;
  if (deliveries.loading && rows.length === 0) return <StateView inline loading />;
  if (deliveries.error && rows.length === 0) {
    return <StateView inline error={deliveries.error} onRetry={() => void deliveries.refetch()} />;
  }
  if (rows.length === 0) return <StateView inline empty={t('notetaker.delivery.panelEmpty')} />;
  const perform = (action: DeliveryAction, id: string) =>
    fireAndForget(deliveries.perform(action, id), logs.crmApp, SCOPE, action);

  return (
    <YStack gap="$3" testID="deliveries-tab">
      {rows.map((row) => {
        const allowed = deliveryActions(row.status);
        return (
          <YStack key={row.id} gap="$1" testID={`delivery-${row.id}`}>
            <XStack justifyContent="space-between" alignItems="center" gap="$2">
              <Text fontWeight="700" flex={1}>
                {row.rule_label || row.rule_id}
              </Text>
              <ToneChip
                label={STATUS[row.status](t)}
                tone={deliveryTone(row.status)}
                testID={`delivery-status-${row.id}`}
              />
            </XStack>
            <Text color="$muted" fontSize="$2">
              {[CHANNEL[row.channel](t), row.target].join(' · ')}
            </Text>
            <Text color="$muted" fontSize="$2">
              {formatDateTime(new Date(row.run_at))}
            </Text>
            {row.error ? (
              <Text color="$danger" fontSize="$2">
                {row.error}
              </Text>
            ) : null}
            {allowed.retry || allowed.cancel ? (
              <XStack gap="$2" flexWrap="wrap">
                {allowed.retry ? (
                  <DuncitButton
                    label={t('notetaker.delivery.retry')}
                    onPress={() => perform('retry', row.id)}
                    variant="outline"
                    size="sm"
                    loading={deliveries.busy === row.id}
                    disabled={deliveries.busy !== null}
                    testID={`delivery-retry-${row.id}`}
                  />
                ) : null}
                {allowed.cancel ? (
                  <DuncitButton
                    label={t('notetaker.delivery.cancel')}
                    onPress={() => perform('cancel', row.id)}
                    variant="outline"
                    tone="danger"
                    size="sm"
                    loading={deliveries.busy === row.id}
                    disabled={deliveries.busy !== null}
                    testID={`delivery-cancel-${row.id}`}
                  />
                ) : null}
              </XStack>
            ) : null}
          </YStack>
        );
      })}
      {deliveries.done ? (
        <Text color="$success" role="status" aria-live="polite" testID="delivery-done">
          {DONE[deliveries.done](t)}
        </Text>
      ) : null}
      {deliveries.actionError ? (
        <Text color="$danger" role="alert" testID="delivery-error">
          {deliveries.actionError}
        </Text>
      ) : null}
    </YStack>
  );
}
