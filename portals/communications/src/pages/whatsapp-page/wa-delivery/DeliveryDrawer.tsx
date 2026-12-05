import { useId } from 'react';
import { useQuery } from '@apollo/client/react';
import { Box, CircularProgress, Divider, Drawer, Stack, Typography } from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import { DuncitIconButton } from '@duncit/buttons';
import { DuncitTabs, useTabParam, type DuncitTabItem } from '@duncit/tabs';
import { StatusChip } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { DELIVERY_COLORS, STATE_KEYS, labelOf, type Translate } from './deliveryHelpers';
import DrawerActions from './DrawerActions';
import DrawerPreview from './DrawerPreview';
import DrawerSummary from './DrawerSummary';
import DrawerTimeline from './DrawerTimeline';
import { DrawerProvider, DrawerWebhooks } from './DrawerTrail';
import { WHATSAPP_DELIVERY_MESSAGE, type DeliveryRow } from './queries';

type TabKey = 'summary' | 'preview' | 'timeline' | 'provider' | 'webhooks';

const drawerTabs = (t: Translate): DuncitTabItem<TabKey>[] => [
  { value: 'summary', label: t('waDelivery.drawer.summary') },
  { value: 'preview', label: t('waDelivery.drawer.preview') },
  { value: 'timeline', label: t('waDelivery.drawer.timeline') },
  { value: 'provider', label: t('waDelivery.drawer.provider') },
  { value: 'webhooks', label: t('waDelivery.drawer.webhooks') },
];

interface Props {
  /** The row to open, or null for a closed drawer. */
  row: DeliveryRow | null;
  onClose: () => void;
  /** Reload the log after something changed the message. */
  onChanged: () => void;
}

/**
 * One message in full: how it looked, every state it passed through and where
 * that came from, the provider's own answer and every webhook post about it.
 */
export default function DeliveryDrawer({ row, onClose, onChanged }: Readonly<Props>) {
  const { t } = useTranslation();
  const titleId = useId();
  const tabs = useTabParam<TabKey>({ items: drawerTabs(t), fallback: 'summary', param: 'selectedtab_delivery' });
  const { data, loading, refetch } = useQuery(WHATSAPP_DELIVERY_MESSAGE, {
    variables: { kind: row?.kind ?? '', id: row?.id ?? '' },
    skip: !row,
    fetchPolicy: 'cache-and-network',
  });
  const message = row ? (data?.whatsappDeliveryMessage ?? null) : null;
  const changed = () => {
    refetch().catch(() => undefined);
    onChanged();
  };

  return (
    <Drawer
      anchor="right"
      open={Boolean(row)}
      onClose={onClose}
      slotProps={{ paper: { 'aria-labelledby': titleId, sx: { width: { xs: '100%', md: 760 }, maxWidth: '100%' } } }}
    >
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', p: 2, pb: 1 }}>
        <Typography variant="h6" component="h2" id={titleId} sx={{ flex: 1, minWidth: 0 }} noWrap>
          {message?.recipient_name || message?.phone || t('waDelivery.drawer.title')}
        </Typography>
        {message && (
          <StatusChip status={message.delivery_status} colorMap={DELIVERY_COLORS} label={labelOf(t, STATE_KEYS, message.delivery_status)} />
        )}
        <DuncitIconButton onClick={onClose} aria-label={t('shell.common.close')}>
          <CloseIcon />
        </DuncitIconButton>
      </Stack>
      <Divider />

      {loading && !message && (
        <Box sx={{ p: 6, textAlign: 'center' }}>
          <CircularProgress aria-label={t('waDelivery.drawer.title')} />
        </Box>
      )}

      {!loading && !message && row && (
        <Typography variant="body2" sx={{ color: 'text.secondary', p: 3 }}>
          {t('waDelivery.drawer.notFound')}
        </Typography>
      )}

      {message && (
        <Stack sx={{ flex: 1, minHeight: 0 }}>
          <DrawerActions message={message} onChanged={changed} />
          <Divider />
          <DuncitTabs {...tabs} idPrefix="delivery-drawer" sx={{ px: 1, minHeight: 40 }} />
          <Divider />
          <Box sx={{ flex: 1, minHeight: 0, overflow: 'auto', p: 2 }}>
            {tabs.value === 'summary' && <DrawerSummary message={message} />}
            {tabs.value === 'preview' && <DrawerPreview message={message} />}
            {tabs.value === 'timeline' && <DrawerTimeline entries={message.timeline} />}
            {tabs.value === 'provider' && <DrawerProvider message={message} />}
            {tabs.value === 'webhooks' && <DrawerWebhooks events={message.webhook_events} />}
          </Box>
        </Stack>
      )}
    </Drawer>
  );
}
