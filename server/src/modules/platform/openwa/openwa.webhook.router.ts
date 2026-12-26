import express, { type Router } from 'express';
import { logs } from '@observability/log';
import { startOnWhatsapp } from '@modules/ai/workflow/services/events.service';
import { routeOpenWaEvent } from '@modules/ai/automation/bot/bot.openwa';
import { accountForSession, parsePayload, storeEvent, validSignature } from './openwa.events';
import { getOpenWaSettings, webhookSecret } from './openwa.settings';

/**
 * `POST /openwa/webhook` — where the OpenWA gateway delivers events (registered by openwa.webhooks.ts).
 * Anything not signed with the server's secret is refused before it is parsed. A good delivery is
 * stored once (repeats count as deliveries) and answered 200 at once, so the gateway's retry queue
 * only replays deliveries Duncit did not take. A storage failure answers 500: the gateway retries it.
 */
const BODY_LIMIT = '1mb';

export function buildOpenWaRouter(): Router {
  const router = express.Router();
  router.post('/webhook', express.raw({ type: 'application/json', limit: BODY_LIMIT }), async (req, res) => {
    const body: unknown = req.body;
    const secret = await webhookSecret();
    if (!Buffer.isBuffer(body) || !validSignature(body, req.get('x-openwa-signature') ?? '', secret)) {
      logs.server.warn('openwa-webhook', 'signature', { msg: 'unsigned or wrongly signed OpenWA delivery refused' });
      res.sendStatus(401);
      return;
    }
    const payload = parsePayload(body.toString('utf8'));
    if (!payload) {
      res.sendStatus(400);
      return;
    }
    if (!(await getOpenWaSettings()).events_enabled) {
      res.sendStatus(202);
      return;
    }
    let fresh = false;
    try {
      fresh = await storeEvent(payload, req.get('x-openwa-idempotency-key') ?? null, req.get('x-openwa-delivery-id') ?? null);
      res.sendStatus(200);
    } catch (error) {
      logs.server.error('openwa-webhook', 'store', { error, event: payload.event });
      res.sendStatus(500);
      return;
    }
    // After the answer: the WhatsApp bots on that number, and the workflows that listen to that chat. A repeat delivery was handled the first time.
    if (fresh) {
      const account = await accountForSession(payload.sessionId).catch(() => null);
      await routeOpenWaEvent(payload.event, payload.data, account);
      await startOnWhatsapp(payload.event, payload.data, account);
    }
  });
  return router;
}
