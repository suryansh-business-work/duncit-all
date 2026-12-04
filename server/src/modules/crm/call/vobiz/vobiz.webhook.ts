import express, { Router, type Request, type Response } from 'express';
import { isValidObjectId } from 'mongoose';
import { communicationLogService } from '@modules/crm/communicationLog/communicationLog.service';
import { logs } from '@observability/log';
import { getWebhookBaseUrl } from '../webhookBase';
import { callEventService } from '../events/callEvent.service';
import { signedStreamUrl, vobizUrls } from './vobiz.calls';
import { vobizCallSettings, vobizCreds } from './vobiz.config';
import { applyVobizStatus, storeRecordingFor } from './vobiz.lifecycle';
import { requireVobizSignature } from './vobiz.signature';
import { VOBIZ_EMPTY, VOBIZ_HANGUP, vobizAiXml, vobizPortalXml, vobizSayHangup } from './vobiz.xml';
import { TEST_CALL_LINE } from './vobiz.probe';

/**
 * Vobiz voice webhooks for CRM calls, mounted under `/vobiz`. Vobiz posts
 * application/x-www-form-urlencoded and signs every request (V3 for the URL,
 * V1 for the parameters); the log id is in the path, which both cover.
 *
 * An answer route never answers 500: Vobiz would retry and the lead would
 * hear silence, so a failure becomes a spoken goodbye instead.
 */

const SETUP_FAILED = 'Sorry, this call could not be connected. Goodbye.';
const AGENT_UNAVAILABLE = 'Sorry, our team member could not join the call. We will call you back. Goodbye.';
/** Bridge results that mean the agent's phone actually joined. */
const AGENT_JOINED = new Set(['completed', 'answered']);

const xml = (res: Response, body: string) => res.type('application/xml').send(body);

function logIdOf(req: Request): string | null {
  const raw = req.params.logId;
  const id = typeof raw === 'string' ? raw : '';
  return isValidObjectId(id) ? id : null;
}

const form = (req: Request): Record<string, unknown> => (req.body ?? {}) as Record<string, unknown>;

/** One posted field as text: Vobiz posts strings; anything else reads as empty. */
const field = (body: Record<string, unknown>, name: string): string => {
  const value = body[name];
  return typeof value === 'string' ? value : '';
};

async function portalAnswer(logId: string, body: Record<string, unknown>): Promise<string> {
  const [creds, settings, meta] = await Promise.all([vobizCreds(), vobizCallSettings(), communicationLogService.getMetadata(logId)]);
  const agent = typeof meta?.agent_number === 'string' ? meta.agent_number : '';
  if (!creds || !agent) return vobizSayHangup(SETUP_FAILED);
  await applyVobizStatus(logId, body, 'in-progress');
  const urls = vobizUrls(creds.baseUrl, logId);
  return vobizPortalXml({
    notice: settings.notice,
    record: settings.record ? { callbackUrl: urls.recording, actionUrl: urls.recordAction } : null,
    listen: settings.liveTranscription ? { url: signedStreamUrl(creds.baseUrl, logId, 'LISTEN'), statusUrl: urls.streamStatus } : null,
    dial: { agent, callerId: creds.fromNumber, actionUrl: urls.dial },
  });
}

async function aiAnswer(logId: string, body: Record<string, unknown>): Promise<string> {
  const [creds, settings] = await Promise.all([vobizCreds(), vobizCallSettings()]);
  if (!creds) return vobizSayHangup(SETUP_FAILED);
  await applyVobizStatus(logId, body, 'in-progress');
  const urls = vobizUrls(creds.baseUrl, logId);
  return vobizAiXml({
    record: settings.record ? { callbackUrl: urls.recording, actionUrl: urls.recordAction } : null,
    streamUrl: signedStreamUrl(creds.baseUrl, logId, 'AI'),
    statusUrl: urls.streamStatus,
  });
}

export function buildVobizWebhookRouter(): Router {
  const router = Router();
  router.use(express.urlencoded({ extended: false }));
  const signed = (route: string) => requireVobizSignature(route, getWebhookBaseUrl);

  // The Tech portal's test call: one fixed line, no call log and nothing written. It is not
  // signature-checked because the entry under test may not be the default one whose token
  // the guard reads, and a forged request here can only fetch this static document.
  router.post('/test-answer', (_req: Request, res: Response) => xml(res, vobizSayHangup(TEST_CALL_LINE)));
  router.post('/test-answer/status', (_req: Request, res: Response) => res.status(200).end());

  router.post('/answer/:mode/:logId', signed('answer'), async (req: Request, res: Response) => {
    const logId = logIdOf(req);
    if (!logId) return xml(res, vobizSayHangup(SETUP_FAILED));
    try {
      const body = form(req);
      return xml(res, req.params.mode === 'ai' ? await aiAnswer(logId, body) : await portalAnswer(logId, body));
    } catch (error) {
      logs.server.error('vobiz', 'answer', { error, log_id: logId, msg: 'Could not answer a Vobiz call' });
      return xml(res, vobizSayHangup(SETUP_FAILED));
    }
  });

  router.post('/ring/:logId', signed('ring'), async (req: Request, res: Response) => {
    const logId = logIdOf(req);
    if (logId) await applyVobizStatus(logId, form(req), 'ringing').catch((error: unknown) => logs.server.warn('vobiz', 'ring', { error, log_id: logId }));
    return res.status(200).end();
  });

  router.post('/hangup/:logId', signed('hangup'), async (req: Request, res: Response) => {
    const logId = logIdOf(req);
    if (logId) await applyVobizStatus(logId, form(req), 'completed').catch((error: unknown) => logs.server.error('vobiz', 'hangup', { error, log_id: logId }));
    return res.status(200).end();
  });

  // The bridge to the agent's phone ended: the call simply ends, or the lead is told the agent never joined.
  router.post('/dial/:logId', signed('dial'), async (req: Request, res: Response) => {
    const logId = logIdOf(req);
    const dialStatus = field(form(req), 'DialStatus').toLowerCase();
    const joined = AGENT_JOINED.has(dialStatus);
    if (logId && !joined) {
      const reason = `The agent phone did not join the call (${dialStatus || 'unknown'}).`;
      await communicationLogService.update(logId, { error_message: reason }).catch(() => null);
      callEventService.record({ log_id: logId, provider: 'VOBIZ', mode: 'PORTAL', kind: 'WEBHOOK', level: 'WARN', message: reason });
    }
    return xml(res, joined ? VOBIZ_HANGUP : vobizSayHangup(AGENT_UNAVAILABLE));
  });

  // Record's first event: nothing to do, and with redirect off the call is not steered from here.
  router.post('/record-action/:logId', signed('record-action'), (_req: Request, res: Response) => xml(res, VOBIZ_EMPTY));

  router.post('/recording/:logId', signed('recording'), (req: Request, res: Response) => {
    const logId = logIdOf(req);
    // Answer at once; the copy can take a while and Vobiz retries slow callbacks.
    if (logId) storeRecordingFor(logId, form(req)).catch((error: unknown) => logs.server.error('vobiz', 'recording', { error, log_id: logId }));
    return res.status(200).end();
  });

  router.post('/stream-status/:logId', signed('stream-status'), (req: Request, res: Response) => {
    const logId = logIdOf(req);
    const body = form(req);
    const event = field(body, 'Event');
    const error = field(body, 'Error');
    if (logId && event) {
      const failed = event === 'DroppedStream' || event === 'DegradedStream' || !!error;
      callEventService.record({
        log_id: logId,
        provider: 'VOBIZ',
        kind: 'STREAM',
        level: failed ? 'WARN' : 'INFO',
        message: error ? `${event}: ${error}` : event,
      });
    }
    return res.status(200).end();
  });

  return router;
}

