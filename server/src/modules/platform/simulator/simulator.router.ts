import path from 'node:path';
import { Router } from 'express';
import { logs } from '@observability/log';
import { openMedia } from './recordings/simulatorMedia';

/**
 * Private simulator media, by a signed link that names one file for a few
 * hours. Served whole or in ranges, so a player can seek; never cached by
 * anything between here and the person, never listed, never by name.
 */
export function buildSimulatorRouter(): Router {
  const router = Router();
  router.get('/media/:link', (req, res) => {
    const file = openMedia(String(req.params.link));
    if (!file) {
      res.status(404).json({ error: 'Not found' });
      return;
    }
    res.set({ 'Cache-Control': 'private, max-age=3600', 'X-Content-Type-Options': 'nosniff', 'Cross-Origin-Resource-Policy': 'cross-origin' });
    if (req.query.download === '1') res.attachment(path.basename(file));
    res.sendFile(path.basename(file), { root: path.dirname(file), cacheControl: false, dotfiles: 'deny' }, (error) => {
      // Most often a player that stopped part-way; headers are already out by then.
      if (!error) return;
      logs.server.debug('simulator', 'media', { error });
      if (!res.headersSent) res.status(404).json({ error: 'Not found' });
    });
  });
  return router;
}
