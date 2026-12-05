import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useApolloClient } from '@apollo/client/react';
import { FormControlLabel, Switch, Tooltip } from '@mui/material';
import { DuncitTable, useApolloTableFetch } from '@duncit/table';
import { useTranslation } from '@duncit/app-settings';
import { useWaCurrency } from '../useWaCurrency';
import { deliveryColumns } from './deliveryColumns';
import DeliveryDrawer from './DeliveryDrawer';
import { WHATSAPP_DELIVERY_LOG, type DeliveryRow } from './queries';

/** How often the log reloads itself while auto-refresh is on. */
export const AUTO_REFRESH_MS = 30_000;

/** Kinds come from different collections, so the kind is part of a row's identity. */
const getRowId = (row: DeliveryRow) => `${row.kind}-${row.id}`;

/**
 * Every WhatsApp message across AiSensy and OpenWA, one row each — automatic,
 * test, one-time-code, campaign and OpenWA sends alike — with where each one
 * really is. Filter, sort, search and download come from the table; a row
 * opens the message in full.
 */
export default function DeliveryLog() {
  const { t } = useTranslation();
  const client = useApolloClient();
  const currency = useWaCurrency();
  const refetchRef = useRef<(() => void) | null>(null);
  const [opened, setOpened] = useState<DeliveryRow | null>(null);
  const [auto, setAuto] = useState(false);

  const fetchRows = useApolloTableFetch<DeliveryRow>(client, WHATSAPP_DELIVERY_LOG, 'whatsappDeliveryLog');
  const columns = useMemo(() => deliveryColumns(t, currency), [t, currency]);
  const openRow = useCallback((row: DeliveryRow) => setOpened(row), []);
  const closeRow = useCallback(() => setOpened(null), []);
  const reload = useCallback(() => refetchRef.current?.(), []);

  useEffect(() => {
    if (!auto) return undefined;
    const timer = setInterval(reload, AUTO_REFRESH_MS);
    return () => clearInterval(timer);
  }, [auto, reload]);

  const toolbar = (
    <Tooltip title={t('waDelivery.autoRefreshHint')} describeChild>
      <FormControlLabel
        control={<Switch size="small" checked={auto} onChange={(_event, checked) => setAuto(checked)} />}
        label={t('waDelivery.autoRefresh')}
      />
    </Tooltip>
  );

  return (
    <>
      <DuncitTable<DeliveryRow>
        tableId="communications-whatsapp-delivery"
        columns={columns}
        fetchRows={fetchRows}
        getRowId={getRowId}
        emptyText={t('waDelivery.empty')}
        defaultSort={{ field: 'created_at', dir: 'desc' }}
        searchPlaceholder={t('waDelivery.search')}
        refetchRef={refetchRef}
        onRowClick={openRow}
        toolbarActions={toolbar}
        ariaLabel={t('waDelivery.tabs.delivery')}
      />
      <DeliveryDrawer row={opened} onClose={closeRow} onChanged={reload} />
    </>
  );
}
