import { useMemo } from 'react';
import { useApolloClient, useMutation } from '@apollo/client/react';
import { DuncitTable, useApolloTableFetch } from '@duncit/table';
import { useDateFormat } from '@duncit/app-settings';
import { notifyError, notifySuccess } from '@duncit/dialogs';

import { useTranslation } from '../i18n';
import { ONBOARDING_DELIVERIES_TABLE, RETRY_ONBOARDING_DELIVERY } from '../queries';
import type { Delivery } from '../types';
import { deliveryColumns } from './deliveryColumns';

const rowId = (row: Delivery) => row.id;

/** Every callback and OpenWA delivery with its attempts; a failed or given-up one can be sent again. */
export default function DeliveriesTable({ events, refreshKey }: Readonly<{ events: readonly string[]; refreshKey: number }>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const client = useApolloClient();
  const [retry] = useMutation(RETRY_ONBOARDING_DELIVERY);
  const fetchRows = useApolloTableFetch<Delivery>(client, ONBOARDING_DELIVERIES_TABLE, 'onboardingDeliveriesTable', {}, [refreshKey]);
  const columns = useMemo(() => {
    const onRetry = async (row: Delivery) => {
      try {
        await retry({ variables: { id: row.id } });
        notifySuccess(t('onboardingIntegrations.deliveries.retried'));
      } catch (caught) {
        notifyError(caught instanceof Error && caught.message ? caught.message : t('onboardingIntegrations.deliveries.retryFailed'));
      }
    };
    return deliveryColumns({ t, formatDateTime, events, onRetry });
  }, [t, formatDateTime, events, retry]);

  return (
    <DuncitTable<Delivery>
      tableId="onboarding-deliveries"
      columns={columns}
      fetchRows={fetchRows}
      getRowId={rowId}
      emptyText={t('onboardingIntegrations.deliveries.empty')}
      searchPlaceholder={t('onboardingIntegrations.deliveries.search')}
    />
  );
}
