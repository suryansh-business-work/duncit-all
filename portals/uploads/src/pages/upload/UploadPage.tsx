import { useState } from 'react';
import { Grid, Stack, TextField } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import { PageHeader, SectionCard } from '@duncit/ui';
import { useCanManageUploads } from '../../lib/roles';
import DeviceUploadCard from './DeviceUploadCard';
import ImportUrlCard from './ImportUrlCard';
import KeepOptionsCard from './KeepOptionsCard';
import { DEFAULT_FOLDER, DEFAULT_KEEP, type KeepOptions } from './queries';
import StorageCard from './StorageCard';
import UploadLinkCard from './UploadLinkCard';

/** The longest folder path the box takes; the server makes every segment folder-safe. */
const FOLDER_MAX = 200;

/**
 * Upload: put a file into a folder three ways — from this device, through a
 * one-time link (curl, scripts, MCP clients), or by having the server fetch a
 * public link. The folder is free-form: the server files it under this
 * environment's media root and makes each segment folder-safe. Choosing the
 * store or a private file is the writers' (the server refuses it to anyone
 * else), so a reader uploads with the defaults.
 */
export default function UploadPage() {
  const { t } = useTranslation();
  const canManage = useCanManageUploads();
  const [folderText, setFolderText] = useState(DEFAULT_FOLDER);
  const [keep, setKeep] = useState<KeepOptions>(DEFAULT_KEEP);
  const folder = folderText.trim() || DEFAULT_FOLDER;

  return (
    <Stack spacing={3}>
      <PageHeader title={t('uploads.upload.title')} subtitle={t('uploads.upload.subtitle')} />
      <Grid container spacing={2}>
        <Grid size={{ xs: 12, lg: 6 }}>
          <SectionCard title={t('uploads.upload.folderTitle')}>
            <TextField
              size="small"
              fullWidth
              label={t('uploads.upload.folder')}
              helperText={t('uploads.upload.folderHint')}
              value={folderText}
              onChange={(event) => setFolderText(event.target.value)}
              slotProps={{ htmlInput: { maxLength: FOLDER_MAX } }}
            />
          </SectionCard>
        </Grid>
        <Grid size={{ xs: 12, lg: 6 }}>
          <StorageCard />
        </Grid>
        {canManage ? (
          <Grid size={12}>
            <KeepOptionsCard keep={keep} onChange={setKeep} />
          </Grid>
        ) : null}
        <Grid size={{ xs: 12, lg: 6 }}>
          <DeviceUploadCard folder={folder} keep={keep} />
        </Grid>
        <Grid size={{ xs: 12, lg: 6 }}>
          <UploadLinkCard folder={folder} keep={keep} />
        </Grid>
        {canManage ? (
          <Grid size={{ xs: 12, lg: 6 }}>
            <ImportUrlCard folder={folder} keep={keep} />
          </Grid>
        ) : null}
      </Grid>
    </Stack>
  );
}
