import { Router } from 'express';
import { logs } from '@observability/log';
import { signedLink } from '@utils/signed-link';
import { readBackup } from './postgresAdmin.host';
import { postgresAdminService } from './postgresAdmin.service';

/**
 * The one way a backup of PostgreSQL leaves the server: a link for one file, signed
 * for someone who was allowed to ask, that stops working within minutes.
 */
const TTL_MS = 5 * 60_000;
export const POSTGRES_BACKUPS_PATH = '/postgres-backups';
export const DOWNLOAD_TTL_SECONDS = TTL_MS / 1000;

const link = signedLink('postgres-backup', TTL_MS);

/** The path of a download, with what allows it. */
export const downloadPath = (name: string): string => `${POSTGRES_BACKUPS_PATH}/download?token=${encodeURIComponent(link.sign(name))}`;

export function buildPostgresBackupRouter(): Router {
  const router = Router();
  router.get('/download', async (req, res) => {
    res.set({ 'Cache-Control': 'no-store, max-age=0', 'X-Robots-Tag': 'noindex, nofollow' });
    const name = link.verify(String(req.query.token ?? ''));
    // Whoever has no good link learns nothing about what is there.
    const backup = name ? await postgresAdminService.backup(name).catch(() => null) : null;
    if (!backup) {
      res.status(404).type('text/plain').send('Not found\n');
      return;
    }
    const reading = readBackup(backup.name);
    const broken = (error: unknown) => {
      logs.server.error('postgresAdmin', 'download', { error, backup: backup.name });
      // The size was promised: a connection cut short is a failed download, not a short file.
      res.destroy();
    };
    res.type('application/octet-stream').attachment(backup.name).set('Content-Length', String(backup.sizeBytes));
    reading.on('error', broken);
    reading.on('exit', (code) => {
      if (code) broken(new Error(`reading the backup ended with ${code}`));
    });
    res.on('close', () => reading.kill());
    reading.stdout.pipe(res);
  });
  return router;
}
