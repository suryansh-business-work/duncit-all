import { useState } from 'react';
import { Stack, Typography } from '@mui/material';
import { ATTACHMENT_ACCEPT_ALL, AttachmentUploadField } from '@duncit/media-picker';
import { useTranslation } from '@duncit/shell';
import { SectionCard } from '@duncit/ui';
import { storeOfUrl } from '../../lib/media-url';
import { graphqlUrl } from '../../runtime';
import StoreResult from './StoreResult';

/** Every kind a person may send from here: the support set, plus audio and archives. */
const ANY_FILE = `${ATTACHMENT_ACCEPT_ALL},audio/*,.zip`;
/** How many files one visit keeps on screen. */
const MAX_FILES = 10;

/**
 * Upload from this device into the chosen folder, through the shared streaming
 * uploader (@duncit/media-picker, direct strategy) — the same path every portal
 * uses, with the admin's caps for the Portals surface. Each file then shows the
 * store it landed in: ImageKit, or the VPS store for files over its ceiling.
 */
export default function DeviceUploadCard({ folder }: Readonly<{ folder: string }>) {
  const { t } = useTranslation();
  const [urls, setUrls] = useState<string[]>([]);
  return (
    <SectionCard title={t('uploads.upload.deviceTitle')}>
      <Stack spacing={1.5}>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {t('uploads.upload.deviceHint')}
        </Typography>
        <AttachmentUploadField
          value={urls}
          onChange={setUrls}
          folder={folder}
          strategy="direct"
          accept={ANY_FILE}
          max={MAX_FILES}
          label={t('uploads.upload.deviceLabel')}
          buttonLabel={t('uploads.upload.deviceButton')}
        />
        {urls.map((url) => (
          <StoreResult key={url} url={url} store={storeOfUrl(url, graphqlUrl)} />
        ))}
      </Stack>
    </SectionCard>
  );
}
