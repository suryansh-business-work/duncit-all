import { startClusterJob } from '@utils/clusterJob';
import { postgresAdminService } from './postgresAdmin.service';

/** Looks every minute whether a backup of PostgreSQL is owed. Answers with what stops it. */
export const startPostgresBackupScheduler = (): (() => void) =>
  startClusterJob({
    component: 'postgres-backup-scheduler',
    operation: 'tick',
    firstDelayMs: 90_000,
    intervalMs: 60_000,
    run: () => postgresAdminService.runIfDue(),
  });
