import { Stack } from '@mui/material';
import { fireAndForget } from '@duncit/logs';
import { useTranslation } from '@duncit/shell';
import { SectionCard } from '@duncit/ui';
import { uploadsLog } from '../../lib/logger';
import type { KeepOptions } from './queries';
import UploadDropZone from './UploadDropZone';
import UploadQueue from './UploadQueue';
import { useUploadQueue } from './useUploadQueue';

interface DeviceUploadCardProps {
  folder: string;
  keep: KeepOptions;
}

/**
 * Upload from this device into the chosen folder and store: drop or choose any
 * number of files, watch each go up, retry one that failed. The admin's caps
 * for the Portals surface apply, like everywhere in the consoles.
 */
export default function DeviceUploadCard({ folder, keep }: Readonly<DeviceUploadCardProps>) {
  const { t } = useTranslation();
  const queue = useUploadQueue();
  return (
    <SectionCard title={t('uploads.upload.deviceTitle')}>
      <Stack spacing={2}>
        <UploadDropZone onFiles={(files) => fireAndForget(queue.add(files, folder, keep), uploadsLog, 'DeviceUploadCard', 'add')} />
        <UploadQueue
          items={queue.items}
          onRetry={(item) => fireAndForget(queue.retry(item), uploadsLog, 'DeviceUploadCard', 'retry')}
          onClear={queue.clearFinished}
        />
      </Stack>
    </SectionCard>
  );
}
