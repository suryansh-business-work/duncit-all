import { Alert, Box, LinearProgress, Stack, Typography } from '@mui/material';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import RefreshIcon from '@mui/icons-material/Refresh';
import StorageIcon from '@mui/icons-material/Storage';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';
import BackupScheduleCard from '../backups/BackupScheduleCard';
import ClonePostgresDialog from './ClonePostgresDialog';
import PostgresBackupsTable from './PostgresBackupsTable';
import PostgresCopiesTable from './PostgresCopiesTable';
import PostgresJobNotice from './PostgresJobNotice';
import PostgresSizesTable from './PostgresSizesTable';
import PostgresTiles from './PostgresTiles';
import { usePostgres } from './usePostgres';

/** Database > PostgreSQL: storage, backups with their schedule, and copies of the payment database. */
export default function PostgresPage() {
  const { t } = useTranslation();
  const page = usePostgres();
  const { storage } = page;

  return (
    <Stack spacing={2.5}>
      <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
        <StorageIcon color="primary" />
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography variant="h5" component="h1" sx={{ fontWeight: 800 }}>
            {t('tech.postgres.title')}
          </Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {t('tech.postgres.subtitle')}
          </Typography>
        </Box>
        {storage?.available && (
          <>
            <DuncitButton variant="outlined" startIcon={<RefreshIcon />} onClick={page.refresh}>
              {t('tech.postgres.refresh')}
            </DuncitButton>
            <DuncitButton variant="outlined" startIcon={<ContentCopyIcon />} onClick={() => page.setCloneOf({ backup: null })} disabled={page.busy}>
              {t('tech.postgres.makeCopy')}
            </DuncitButton>
            <DuncitButton variant="contained" startIcon={<PlayArrowIcon />} onClick={page.onBackup} disabled={page.busy}>
              {t('tech.postgres.backupNow')}
            </DuncitButton>
          </>
        )}
      </Stack>

      {page.loading && !storage && <LinearProgress />}
      {page.storageError && <Alert severity="error">{t('tech.postgres.loadError', { vars: { message: page.storageError } })}</Alert>}
      {storage && !storage.available && <Alert severity="info">{t('tech.postgres.notHere')}</Alert>}

      {storage?.available && (
        <>
          {page.job && <PostgresJobNotice job={page.job} />}
          <PostgresTiles storage={storage} />
          {page.stateError && <Alert severity="error">{t('tech.postgres.scheduleError', { vars: { message: page.stateError } })}</Alert>}
          {page.settings && <BackupScheduleCard settings={page.settings} saving={page.saving} error={null} onSave={page.onSaveSettings} />}
          <PostgresBackupsTable
            {...page.backups}
            onDownload={page.onDownload}
            onClone={(row) => page.setCloneOf({ backup: row.name })}
            onDelete={page.onDeleteBackup}
          />
          <PostgresCopiesTable {...page.copies} onDelete={page.onDeleteCopy} />
          <PostgresSizesTable {...page.sizes} />
        </>
      )}

      {page.cloneOf && (
        <ClonePostgresDialog backup={page.cloneOf.backup} busy={page.cloning} onClose={() => page.setCloneOf(null)} onConfirm={page.onClone} />
      )}
    </Stack>
  );
}
