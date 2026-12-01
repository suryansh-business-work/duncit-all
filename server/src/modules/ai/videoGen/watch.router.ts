import { Router, type Request, type Response } from 'express';
import { logs } from '@observability/log';
import { ReelExportModel } from '@modules/ai/reel/reel.export.model';
import { exportFilePath } from '@modules/ai/reel/reel.export.store';
import { VideoShareModel } from './share.model';
import { watchLink } from './share.service';
import { buildVideoBridgeRouter } from './bridge.router';

/**
 * A shared video's file, for its watch page: GET /video-gen/watch/<token>.
 *
 * The token names the share and lasts minutes; the share is looked up on every
 * request, so a video made private stops at the next byte range rather than
 * when the link runs out. `sendFile` answers ranges, which a phone's player
 * needs before it will play at all.
 */

const reject = (res: Response) => {
  res.status(404).type('text/plain').send('Not found\n');
};

async function sendVideo(req: Request, res: Response): Promise<void> {
  const raw = req.params.token;
  const shareId = watchLink.verify(Array.isArray(raw) ? raw[0] : raw);
  const share = shareId ? await VideoShareModel.findOne({ _id: shareId, visibility: 'PUBLIC' }).select('export_id') : null;
  const file = share ? await ReelExportModel.findOne({ _id: share.export_id, status: 'READY' }).select('stored_name mime_type') : null;
  const path = file?.stored_name ? exportFilePath(file.stored_name) : null;
  if (!file || !path) return reject(res);
  res.setHeader('Content-Type', file.mime_type);
  res.setHeader('Content-Disposition', 'inline');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'private, no-store');
  res.sendFile(path, { acceptRanges: true, cacheControl: false, dotfiles: 'deny' }, (error) => {
    // A viewer who seeks or leaves aborts the transfer; only a file that is not there is worth a line.
    if (!error || res.headersSent || req.destroyed) return;
    logs.server.warn('video-gen', 'watch', { error, share_id: shareId });
    reject(res);
  });
}

/** Everything under `/video-gen`: the bridge's calls, and the watch page's video. */
export function buildVideoGenRouter(): Router {
  const router = Router();
  router.use('/bridge', buildVideoBridgeRouter());
  router.get('/watch/:token', (req, res) => {
    sendVideo(req, res).catch((error: unknown) => {
      logs.server.error('video-gen', 'watch', { error });
      if (!res.headersSent) reject(res);
    });
  });
  return router;
}
