import { useMutation } from '@apollo/client/react';
import { notify, useConfirm } from '@duncit/dialogs';
import { useTranslation } from '@duncit/app-settings';
import { errorText } from './deliveryHelpers';
import { REFRESH_WHATSAPP_DELIVERY, RETRY_WHATSAPP_MESSAGE, type DeliveryMessage } from './queries';

/**
 * What a person can do with one message: ask AiSensy about it again, copy its
 * id, and send a failed one again. Only the last sends anything, and only
 * after a confirm that says it is a new, paid message.
 */
export function useDeliveryActions(message: DeliveryMessage, onChanged: () => void) {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const [refreshMutation, refreshState] = useMutation(REFRESH_WHATSAPP_DELIVERY);
  const [retryMutation, retryState] = useMutation(RETRY_WHATSAPP_MESSAGE);

  const fail = (error: unknown) => notify(t('waDelivery.action.failed', { vars: { message: errorText(error) } }), 'error');

  const refresh = async () => {
    try {
      const { data } = await refreshMutation({ variables: { id: message.id } });
      const result = data?.refreshWhatsappDeliveryStatus;
      if (result?.error) {
        fail(result.error);
        return;
      }
      const changed = result?.found.some((entry) => entry.changed) ?? false;
      notify(t(changed ? 'waDelivery.action.refreshed' : 'waDelivery.action.refreshNothing'), changed ? 'success' : 'info');
      onChanged();
    } catch (error) {
      fail(error);
    }
  };

  const copyId = async () => {
    try {
      await globalThis.navigator.clipboard.writeText(message.message_id);
      notify(t('waDelivery.action.copied'), 'success');
    } catch (error) {
      fail(error);
    }
  };

  const retry = async () => {
    const ok = await confirm({
      title: t('waDelivery.action.retryTitle'),
      message: t('waDelivery.action.retryMessage', { vars: { phone: message.phone } }),
      confirmLabel: t('waDelivery.action.retryConfirm'),
      confirmColor: 'warning',
    });
    if (!ok) return;
    try {
      const { data } = await retryMutation({ variables: { id: message.id } });
      const result = data?.retryWhatsappMessage;
      if (result?.delivery_status === 'SUBMITTED') notify(t('waDelivery.action.retried'), 'success');
      else notify(t('waDelivery.action.retryRefused', { vars: { reason: result?.reason ?? '' } }), 'warning');
      onChanged();
    } catch (error) {
      fail(error);
    }
  };

  return { refresh, copyId, retry, refreshing: refreshState.loading, retrying: retryState.loading };
}
