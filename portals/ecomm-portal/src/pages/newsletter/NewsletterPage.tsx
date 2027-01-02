import { useMemo } from 'react';
import { Stack } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import { dateColumn, type DuncitColumn } from '@duncit/table';
import { PageHeader } from '@duncit/ui';
import { FlagChip } from '../../components/chips';
import StoreTable from '../../components/StoreTable';
import { STORE_SUBSCRIBERS_TABLE, type StoreSubscriberRow } from './queries';

/** The people who signed up for the newsletter on the pet store. */
export default function NewsletterPage() {
  const { t } = useTranslation();

  const columns = useMemo<DuncitColumn<StoreSubscriberRow>[]>(() => {
    const renderState = (row: StoreSubscriberRow) => (
      <FlagChip on={!row.unsubscribed_at} onLabel={t('ecommPortal.newsletter.active')} offLabel={t('ecommPortal.newsletter.unsubscribed')} />
    );
    return [
      { field: 'email', headerName: t('shell.common.email'), type: 'text', minWidth: 240, flex: 1 },
      // Sorted by the day they left; the "Left on" column is the one to filter by.
      { field: 'status', headerName: t('shell.common.status'), type: 'text', width: 150, filterable: false, cellRenderer: renderState },
      dateColumn<StoreSubscriberRow>({ headerName: t('ecommPortal.newsletter.joined'), hide: false, width: 190 }),
      dateColumn<StoreSubscriberRow>({ field: 'unsubscribed_at', headerName: t('ecommPortal.newsletter.left'), hide: false, width: 160 }),
    ];
  }, [t]);

  return (
    <Stack spacing={3}>
      <PageHeader title={t('ecommPortal.nav.newsletter')} subtitle={t('ecommPortal.newsletter.subtitle')} />
      <StoreTable<StoreSubscriberRow>
        tableId="ecomm-newsletter"
        query={STORE_SUBSCRIBERS_TABLE}
        resultKey="storeNewsletterSubscribersTable"
        columns={columns}
        ariaLabel={t('ecommPortal.nav.newsletter')}
        emptyText={t('ecommPortal.newsletter.empty')}
        searchPlaceholder={t('ecommPortal.newsletter.search')}
        defaultSort={{ field: 'created_at', dir: 'desc' }}
      />
    </Stack>
  );
}
