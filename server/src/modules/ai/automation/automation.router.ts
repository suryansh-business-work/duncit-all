import { timingSafeEqual } from 'node:crypto';
import express, { Router, type ErrorRequestHandler, type NextFunction, type Request, type RequestHandler, type Response } from 'express';
import { getRuntimeEnvValue } from '@config/runtimeEnv';
import { logs } from '@observability/log';
import { aisensyAccountExists, DEFAULT_AISENSY_ACCOUNT } from '@modules/platform/aisensy/aisensy.accounts';
import { recordWebhook } from '@modules/platform/aisensy/aisensy.logs.service';
import { parseDeliveryReceipt, type DeliveryReceipt } from '@modules/platform/whatsapp/delivery/delivery.receipt';
import { markReceived, processReceipt } from '@modules/platform/whatsapp/delivery/delivery.webhook';
import { inboundWhatsapp, parseWhatsappInbound } from './automation.inbound';

/**
 * The door an incoming WhatsApp message comes through.
 *
 * AiSensy posts every message a contact sends to the webhook configured in its
 * console. That webhook carries no signature, so the address itself has to be
 * the secret: the URL is `/automation/whatsapp/inbound?secret=…` and the value
 * is the Webhook Secret on the AiSensy entry in Tech > Environment. No secret
 * configured means the door is shut — a webhook anyone can post to would be a
 * way to start flows, and their paid messages, at any number.
 *
 * It answers 200 the moment the message is accepted and does the work after:
 * AiSensy retries a slow webhook, and a retry is a duplicate message.
 */
function secretMatches(given: string, expected: string): boolean {
  // An unset secret refuses everything — it must never match an empty header.
  if (!given || !expected) return false;
  if (given.length !== expected.length) return false;
  return timingSafeEqual(Buffer.from(given), Buffer.from(expected));
}

/** Why a post was refused at the door — for the webhook log, which never keeps the secret itself. */
export function secretRefusal(given: string, expected: string): string {
  if (!expected) return 'SECRET_NOT_CONFIGURED';
  return given ? 'SECRET_WRONG' : 'SECRET_MISSING';
}

/** File a receipt post, then write it onto its message — after AiSensy has had its answer. */
async function takeReceiptPost(receipt: DeliveryReceipt, account: string, payload: unknown): Promise<void> {
  const id = await recordWebhook({
    event: `receipt.${receipt.state.toLowerCase()}`,
    result: 'ACCEPTED',
    account,
    payload,
    message_id: receipt.message_id,
  });
  if (id) await markReceived(id, receipt);
  await processReceipt(receipt, id);
}

/**
 * A body that is not JSON fails before any handler runs; it is filed (without the body) rather than lost.
 * Mounted on each route, not the router: only inside the route does `req.params` still hold the account.
 */
export const malformedBody: ErrorRequestHandler = (error, req, res, next) => {
  if ((error as { type?: string })?.type !== 'entity.parse.failed') {
    next(error);
    return;
  }
  recordWebhook({ event: 'unknown', result: 'REJECTED', reason: 'MALFORMED_JSON', account: String(req.params.account ?? DEFAULT_AISENSY_ACCOUNT) });
  res.status(400).json({ ok: false, error: 'The body is not valid JSON' });
};

export function buildAutomationRouter(): Router {
  const router = Router();

  // The secret is checked before the body is even read; only then is AiSensy's
  // JSON parsed (the app has no global body parser, so without this every
  // message arrived as an undefined body and was "ignored").
  const requireSecret: RequestHandler = async (req, res, next) => {
    const expected = await getRuntimeEnvValue('AISENSY_WEBHOOK_SECRET');
    const header = req.get('x-webhook-secret') ?? '';
    const given = typeof req.query.secret === 'string' ? req.query.secret : header;
    if (!secretMatches(given, expected)) {
      // Refused before the body is read, so the log row holds no payload — and never the secret.
      recordWebhook({
        event: 'unknown',
        result: 'REJECTED',
        reason: secretRefusal(given, expected),
        account: String(req.params.account ?? DEFAULT_AISENSY_ACCOUNT),
      });
      res.status(403).json({ ok: false, error: 'Webhook secret missing or wrong' });
      return;
    }
    next();
  };

  /** One AiSensy number's webhook: the message is that number's, and only its bots hear it. */
  const handle = (account: string): RequestHandler => (req, res) => {
    const message = parseWhatsappInbound(req.body);
    if (!message) {
      // Delivery receipts and read events arrive on the same webhook; they carry no text.
      const receipt = parseDeliveryReceipt(req.body);
      if (!receipt) {
        recordWebhook({ event: 'ignored', result: 'ACCEPTED', reason: 'NO_TEXT_OR_RECEIPT', account, payload: req.body });
        res.status(200).json({ ok: true, ignored: true });
        return;
      }
      // Answered first: AiSensy retries a slow webhook, and a retry is a duplicate post.
      res.status(200).json({ ok: true });
      takeReceiptPost(receipt, account, req.body).catch((error) => logs.server.error('automation', 'receipt', { error }));
      return;
    }
    recordWebhook({ event: 'message', result: 'ACCEPTED', account, payload: req.body });
    res.status(200).json({ ok: true });
    inboundWhatsapp({ ...message, provider: 'AISENSY', account_key: account }).catch((error) =>
      logs.server.error('automation', 'inbound', { error, from: message.from, account })
    );
  };

  // The main number keeps the address it always had.
  router.post('/whatsapp/inbound', requireSecret, express.json({ limit: '256kb' }), handle(DEFAULT_AISENSY_ACCOUNT), malformedBody);

  // Every other number posts to its own address, so a message is never heard by another number's bots.
  router.post('/whatsapp/inbound/:account', requireSecret, express.json({ limit: '256kb' }), async (req: Request<{ account: string }>, res: Response, next: NextFunction) => {
    const account = String(req.params.account);
    const known = await aisensyAccountExists(account).catch((error: unknown) => {
      logs.server.error('automation', 'inbound account lookup', { error, account });
      return false;
    });
    if (!known) {
      recordWebhook({ event: 'unknown', result: 'REJECTED', reason: 'UNKNOWN_ACCOUNT', account, payload: req.body });
      res.status(404).json({ ok: false, error: 'Unknown AiSensy number' });
      return;
    }
    handle(account)(req, res, next);
  }, malformedBody);

  return router;
}
