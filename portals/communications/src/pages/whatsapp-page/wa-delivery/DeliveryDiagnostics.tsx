import { useMutation, useQuery } from '@apollo/client/react';
import { Alert, Box, List, ListItem, ListItemText, Skeleton, Stack, Typography } from '@mui/material';
import SyncIcon from '@mui/icons-material/Sync';
import { DuncitButton } from '@duncit/buttons';
import { notify } from '@duncit/dialogs';
import { SectionCard, StatCard, StatusChip } from '@duncit/ui';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { FieldList } from './DrawerSummary';
import { HEALTH_CHECK_KEYS, LEVEL_COLORS, LEVEL_KEYS, errorText, labelOf } from './deliveryHelpers';
import { RECONCILE_WHATSAPP_DELIVERY, WHATSAPP_WEBHOOK_HEALTH } from './queries';

/**
 * Whether delivery tracking works: each check OK, needing a look or broken,
 * the webhook's last 24 hours, the reconciler, and what AiSensy cannot do
 * from here at all. Asking AiSensy about waiting messages never sends anything.
 */
export default function DeliveryDiagnostics() {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const { data, loading, error, refetch } = useQuery(WHATSAPP_WEBHOOK_HEALTH, { fetchPolicy: 'cache-and-network' });
  const [reconcile, reconcileState] = useMutation(RECONCILE_WHATSAPP_DELIVERY);
  const health = data?.whatsappWebhookHealth;
  const when = (value: string) => (value ? formatDateTime(value) : t('waDelivery.health.never'));

  const runReconcile = async () => {
    try {
      const result = await reconcile();
      notify(t('waDelivery.action.reconciled', { vars: { count: result.data?.reconcileWhatsappDelivery ?? 0 } }), 'success');
      await refetch();
    } catch (error_) {
      notify(t('waDelivery.action.failed', { vars: { message: errorText(error_) } }), 'error');
    }
  };

  if (error) return <Alert severity="error">{t('waDelivery.health.loadFailed')}</Alert>;
  if (loading && !health) return <Skeleton variant="rounded" height={240} />;
  if (!health) return null;

  const counts = [
    [t('waDelivery.health.received'), health.received_24h],
    [t('waDelivery.health.processed'), health.processed_24h],
    [t('waDelivery.health.duplicate'), health.duplicate_24h],
    [t('waDelivery.health.unmatched'), health.unmatched_24h],
    [t('waDelivery.health.failed'), health.failed_24h],
    [t('waDelivery.health.rejected'), health.rejected_24h],
  ] as const;

  return (
    <Stack spacing={2}>
      <SectionCard title={t('waDelivery.health.title')}>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 2 }}>
          <Typography variant="body2">{t('waDelivery.health.status')}</Typography>
          <StatusChip status={health.status} colorMap={LEVEL_COLORS} label={labelOf(t, LEVEL_KEYS, health.status)} />
          <Box sx={{ flex: 1 }} />
          <DuncitButton size="small" startIcon={<SyncIcon />} onClick={runReconcile} loading={reconcileState.loading}>
            {t('waDelivery.action.reconcile')}
          </DuncitButton>
        </Stack>
        <List dense disablePadding>
          {health.checks.map((check) => (
            <ListItem key={check.key} disableGutters divider secondaryAction={<StatusChip status={check.level} colorMap={LEVEL_COLORS} label={labelOf(t, LEVEL_KEYS, check.level)} />}>
              <ListItemText primary={labelOf(t, HEALTH_CHECK_KEYS, check.key)} secondary={check.value || undefined} />
            </ListItem>
          ))}
        </List>
      </SectionCard>

      <SectionCard title={t('waDelivery.health.counts')}>
        <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: 'repeat(2, 1fr)', md: 'repeat(6, 1fr)' }, mb: 2 }}>
          {counts.map(([label, value]) => (
            <StatCard key={label} label={label} value={String(value)} labelVariant="caption" />
          ))}
        </Box>
        <FieldList
          fields={[
            [t('waDelivery.health.pendingReconcile'), String(health.pending_reconcile)],
            [t('waDelivery.health.lastEvent'), when(health.last_event_at)],
            [t('waDelivery.health.lastReceipt'), when(health.last_receipt_at)],
            [t('waDelivery.health.lastReconcile'), when(health.last_reconcile_at)],
          ]}
        />
      </SectionCard>

      <SectionCard title={t('waDelivery.health.capabilities')}>
        <List dense disablePadding>
          {data.aisensyCapabilities.map((capability) => (
            <ListItem
              key={capability.operation}
              disableGutters
              divider
              secondaryAction={
                <StatusChip
                  status={capability.supported ? 'OK' : 'FAIL'}
                  colorMap={LEVEL_COLORS}
                  label={t(capability.supported ? 'waDelivery.health.supported' : 'waDelivery.health.unsupported')}
                />
              }
            >
              <ListItemText primary={capability.operation} secondary={capability.reason || undefined} />
            </ListItem>
          ))}
        </List>
      </SectionCard>
    </Stack>
  );
}
