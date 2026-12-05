import { useId } from 'react';
import { useMutation } from '@apollo/client/react';
import { Box, Divider, Drawer, Stack, Typography } from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import ReplayIcon from '@mui/icons-material/Replay';
import { DuncitButton, DuncitIconButton } from '@duncit/buttons';
import { notify, useConfirm } from '@duncit/dialogs';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { FieldList } from './DrawerSummary';
import { PROCESSING_KEYS, STATE_KEYS, WEBHOOK_RESULT_KEYS, errorText, labelOf } from './deliveryHelpers';
import { REPLAY_AISENSY_WEBHOOK, type WebhookRow } from './queries';

/** Only a receipt that failed or matched nothing has anything to gain from a replay. */
export const canReplay = (row: WebhookRow) => row.result === 'ACCEPTED' && (row.processing_status === 'FAILED' || row.processing_status === 'UNMATCHED');

interface Props {
  row: WebhookRow | null;
  onClose: () => void;
  /** Called with the post as it stands after a replay. */
  onReplayed: (row: WebhookRow) => void;
}

/** One webhook post in full: what came in, what processing did, and a replay. */
export default function WebhookDetail({ row, onClose, onReplayed }: Readonly<Props>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const confirm = useConfirm();
  const titleId = useId();
  const [replay, { loading }] = useMutation(REPLAY_AISENSY_WEBHOOK);

  const runReplay = async (target: WebhookRow) => {
    const ok = await confirm({
      title: t('waDelivery.action.replayTitle'),
      message: t('waDelivery.action.replayMessage'),
      confirmLabel: t('waDelivery.action.replay'),
    });
    if (!ok) return;
    try {
      const { data } = await replay({ variables: { id: target.id } });
      notify(t('waDelivery.action.replayed'), 'success');
      if (data) onReplayed(data.replayAisensyWebhook);
    } catch (error) {
      notify(t('waDelivery.action.failed', { vars: { message: errorText(error) } }), 'error');
    }
  };

  return (
    <Drawer
      anchor="right"
      open={Boolean(row)}
      onClose={onClose}
      slotProps={{ paper: { 'aria-labelledby': titleId, sx: { width: { xs: '100%', md: 640 }, maxWidth: '100%' } } }}
    >
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', p: 2, pb: 1 }}>
        <Typography variant="h6" component="h2" id={titleId} sx={{ flex: 1, minWidth: 0, fontFamily: 'monospace' }} noWrap>
          {row?.event}
        </Typography>
        <DuncitIconButton onClick={onClose} aria-label={t('shell.common.close')}>
          <CloseIcon />
        </DuncitIconButton>
      </Stack>
      <Divider />
      {row && (
        <Stack spacing={2} sx={{ p: 2, overflow: 'auto' }}>
          {canReplay(row) && (
            <Box>
              <DuncitButton size="small" startIcon={<ReplayIcon />} onClick={() => runReplay(row)} loading={loading}>
                {t('waDelivery.action.replay')}
              </DuncitButton>
            </Box>
          )}
          <FieldList
            fields={[
              [t('waDelivery.webhook.when'), formatDateTime(row.at)],
              [t('waDelivery.webhook.result'), labelOf(t, WEBHOOK_RESULT_KEYS, row.result)],
              [t('waDelivery.webhook.reason'), row.reason],
              [t('waDelivery.webhook.processing'), labelOf(t, PROCESSING_KEYS, row.processing_status)],
              [t('waDelivery.webhook.matched'), row.matched_id ? `${row.matched_kind} ${row.matched_id}` : t('waDelivery.webhook.unmatched')],
              [t('waDelivery.webhook.state'), labelOf(t, STATE_KEYS, row.delivery_state)],
              [t('waDelivery.drawer.field.messageId'), row.message_id],
              [t('waDelivery.drawer.field.wamid'), row.wamid],
              [t('waDelivery.drawer.field.failure'), [row.failure_code, row.failure_reason].filter(Boolean).join(' · ')],
              [t('waDelivery.webhook.error'), row.error],
              [t('waDelivery.webhook.replays'), String(row.replay_count)],
            ]}
          />
          <Typography variant="subtitle2" component="h3">
            {t('waDelivery.webhook.payload')}
          </Typography>
          <Box component="pre" sx={{ m: 0, p: 1.5, borderRadius: 1, bgcolor: 'action.hover', fontSize: 12, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
            {row.payload}
          </Box>
        </Stack>
      )}
    </Drawer>
  );
}
