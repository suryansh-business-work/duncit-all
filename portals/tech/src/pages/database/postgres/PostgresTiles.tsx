import { Box } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import Tile from '../../server/ServerStatCard';
import { formatBytes } from '../../server/format';
import type { PostgresStorage } from './queries';

/** The room the database, its backups and its copies take on the server. */
export default function PostgresTiles({ storage }: Readonly<{ storage: PostgresStorage }>) {
  const { t } = useTranslation();
  const { diskFreeBytes: free, diskTotalBytes: total } = storage;
  return (
    <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', lg: 'repeat(4, 1fr)' } }}>
      <Tile
        label={t('tech.postgres.tileDatabase')}
        value={formatBytes(storage.databaseBytes)}
        sub={t('tech.postgres.tileDatabaseSub', { vars: { name: String(storage.database), version: String(storage.version) } })}
      />
      <Tile label={t('tech.postgres.tileBackups')} value={formatBytes(storage.backupsBytes)} sub={t('tech.postgres.tileBackupsSub')} />
      <Tile label={t('tech.postgres.tileCopies')} value={formatBytes(storage.copiesBytes)} sub={t('tech.postgres.tileCopiesSub')} />
      <Tile
        label={t('tech.postgres.tileDisk')}
        value={formatBytes(total - free)}
        sub={t('tech.postgres.tileDiskSub', { vars: { free: formatBytes(free), total: formatBytes(total) } })}
        percent={Math.round(((total - free) / total) * 1000) / 10}
      />
    </Box>
  );
}
