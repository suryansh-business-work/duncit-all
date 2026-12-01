import { Alert, LinearProgress, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';
import { formatBytes } from '@duncit/utils';
import StoreResult from './StoreResult';
import type { QueueItem } from './useUploadQueue';

interface UploadQueueProps {
  items: readonly QueueItem[];
  onRetry: (item: QueueItem) => void;
  onClear: () => void;
}

function QueueRow({ item, onRetry }: Readonly<{ item: QueueItem; onRetry: (item: QueueItem) => void }>) {
  const { t } = useTranslation();
  return (
    <Stack component="li" spacing={0.75} data-testid={`uploads-queue-${item.status}`}>
      <Stack direction="row" spacing={1} sx={{ justifyContent: 'space-between' }}>
        <Typography variant="body2" noWrap sx={{ minWidth: 0 }}>
          {item.file.name}
        </Typography>
        <Typography variant="caption" sx={{ color: 'text.secondary', flexShrink: 0 }}>
          {item.status === 'UPLOADING'
            ? t('uploads.upload.progress', { vars: { percent: item.progress, size: formatBytes(item.file.size) } })
            : formatBytes(item.file.size)}
        </Typography>
      </Stack>
      {item.status === 'UPLOADING' ? (
        <LinearProgress
          // At 100 % the bytes are up and the server is storing them.
          variant={item.progress >= 100 ? 'indeterminate' : 'determinate'}
          value={item.progress}
          aria-label={item.file.name}
        />
      ) : null}
      {item.error ? (
        <Alert
          severity="error"
          action={
            <DuncitButton color="inherit" size="small" onClick={() => onRetry(item)}>
              {t('shell.common.retry')}
            </DuncitButton>
          }
        >
          {item.error}
        </Alert>
      ) : null}
      {item.stored ? <StoreResult file={item.stored} /> : null}
    </Stack>
  );
}

/** Every file sent from this page in this visit: its progress, where it landed, or why it did not — with Retry. */
export default function UploadQueue({ items, onRetry, onClear }: Readonly<UploadQueueProps>) {
  const { t } = useTranslation();
  if (!items.length) return null;
  const finished = items.some((item) => item.status !== 'UPLOADING');
  return (
    <Stack spacing={1.5}>
      <Stack component="ul" spacing={2} aria-live="polite" aria-label={t('uploads.upload.queueLabel')} sx={{ listStyle: 'none', m: 0, p: 0 }}>
        {items.map((item) => (
          <QueueRow key={item.id} item={item} onRetry={onRetry} />
        ))}
      </Stack>
      {finished ? (
        <DuncitButton size="small" onClick={onClear} sx={{ alignSelf: 'flex-start' }}>
          {t('uploads.upload.clearFinished')}
        </DuncitButton>
      ) : null}
    </Stack>
  );
}
