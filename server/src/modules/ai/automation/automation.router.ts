import { timingSafeEqual } from 'node:crypto';
import express, { Router, type RequestHandler } from 'express';
import { getRuntimeEnvValue } from '@config/runtimeEnv';
import { logs } from '@observability/log';
import { parseReceipt, takeReceipt } from '@modules/crm/marketing/campaigns/whatsapp/whatsapp.outcomes';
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
      res.status(403).json({ ok: false, error: 'Webhook secret missing or wrong' });
      return;
    }
    next();
  };

  router.post('/whatsapp/inbound', requireSecret, express.json({ limit: '256kb' }), (req, res) => {
    const message = parseWhatsappInbound(req.body);
    if (!message) {
      // Delivery receipts and read events arrive on the same webhook; they carry no text.
      const receipt = parseReceipt(req.body);
      res.status(200).json(receipt ? { ok: true } : { ok: true, ignored: true });
      if (receipt) takeReceipt(receipt).catch((error) => logs.server.error('automation', 'receipt', { error }));
      return;
    }
    res.status(200).json({ ok: true });
    inboundWhatsapp(message).catch((error) =>
      logs.server.error('automation', 'inbound', { error, from: message.from })
    );
  });

  return router;
}
