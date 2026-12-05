import { Stack, Tooltip } from '@mui/material';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import RefreshIcon from '@mui/icons-material/Refresh';
import ReplayIcon from '@mui/icons-material/Replay';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import { RETRY_BLOCK_KEYS, labelOf } from './deliveryHelpers';
import { useDeliveryActions } from './useDeliveryActions';
import type { DeliveryMessage } from './queries';

/**
 * Ask AiSensy again, copy the id, send a failed message again. Each is
 * disabled with the reason when the message does not allow it.
 */
export default function DrawerActions({ message, onChanged }: Readonly<{ message: DeliveryMessage; onChanged: () => void }>) {
  const { t } = useTranslation();
  const actions = useDeliveryActions(message, onChanged);
  const retryBlock = message.retry_block;

  return (
    <Stack direction="row" spacing={1} useFlexGap sx={{ p: 2, flexWrap: 'wrap' }}>
      <DuncitButton size="small" startIcon={<RefreshIcon />} onClick={actions.refresh} loading={actions.refreshing} disabled={!message.can_refresh}>
        {t('waDelivery.action.refresh')}
      </DuncitButton>
      <DuncitButton size="small" startIcon={<ContentCopyIcon />} onClick={actions.copyId} disabled={!message.message_id}>
        {t('waDelivery.action.copyId')}
      </DuncitButton>
      <Tooltip title={retryBlock ? labelOf(t, RETRY_BLOCK_KEYS, retryBlock) : ''}>
        <span>
          <DuncitButton size="small" color="warning" startIcon={<ReplayIcon />} onClick={actions.retry} loading={actions.retrying} disabled={Boolean(retryBlock)}>
            {t('waDelivery.action.retry')}
          </DuncitButton>
        </span>
      </Tooltip>
    </Stack>
  );
}
