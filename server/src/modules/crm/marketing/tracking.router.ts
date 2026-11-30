import { Router } from 'express';
import { TRACKING_PIXEL, campaignTrackingService } from './tracking.service';
import { visitorOf } from './campaigns/campaignVisitor';
import { leave, unsubscribeUrl } from './campaigns/email/email.tracking';
import { followCode } from './campaigns/whatsapp/whatsapp.tracking';
import { logs } from '@observability/log';

/** A recipient's links carry their own key; an older campaign's carry none. */
const keyOf = (raw: unknown): string | undefined => (typeof raw === 'string' && raw.length <= 64 ? raw : undefined);

/**
 * Public campaign-tracking endpoints, hit by mail clients rather than by our
 * own apps: no auth, no CORS, and never an error page — a broken pixel or a
 * dead-end link is a worse outcome for the recipient than a lost count.
 */
export function buildCampaignTrackingRouter() {
  const router = Router();

  // The open pixel. Always returns the image, even for an unknown campaign:
  // a mail client showing a broken-image icon would tell the recipient they
  // are being counted, which is not the pixel's business to announce.
  router.get('/o/:campaignId', async (req, res) => {
    try {
      await campaignTrackingService.recordOpen(String(req.params.campaignId), new Date(), keyOf(req.query.r), visitorOf(req));
    } catch (error) {
      logs.server.error('campaignTracking', 'recordOpen', { error });
    }
    res.set({
      'Content-Type': 'image/gif',
      // Proxies caching the pixel would swallow every open after the first.
      'Cache-Control': 'no-store, no-cache, must-revalidate, private',
      Pragma: 'no-cache',
      Expires: '0',
    });
    res.end(TRACKING_PIXEL);
  });

  // A tracked link. The index resolves against the campaign's stored link
  // table, so this endpoint can only ever send someone to a URL that was in
  // the email we sent.
  router.get('/c/:campaignId/:index', async (req, res) => {
    const index = Number.parseInt(String(req.params.index), 10);
    const url = await campaignTrackingService.resolveClick(String(req.params.campaignId), index, new Date(), keyOf(req.query.r), visitorOf(req));
    if (!url) {
      res.status(404).type('text/plain').send('This link has expired.');
      return;
    }
    res.redirect(302, url);
  });

  // Every image in the email comes through here, so a picture the recipient
  // chose to load counts as evidence the mail was opened even when the 1×1
  // pixel was blocked. An unresolvable index falls back to the pixel rather
  // than a 404 — a broken image in someone's inbox helps nobody.
  router.get('/i/:campaignId/:index', async (req, res) => {
    const index = Number.parseInt(String(req.params.index), 10);
    let url: string | null = null;
    try {
      url = await campaignTrackingService.recordImageLoad(String(req.params.campaignId), index, new Date(), keyOf(req.query.r), visitorOf(req));
    } catch (error) {
      logs.server.error('campaignTracking', 'recordImageLoad', { error });
    }
    if (!url) {
      res.set('Content-Type', 'image/gif').end(TRACKING_PIXEL);
      return;
    }
    res.redirect(302, url);
  });

  // A WhatsApp message's link: the code is one person's, and goes only where the campaign said.
  router.get('/w/:code', async (req, res) => {
    const url = await followCode(String(req.params.code), visitorOf(req));
    if (!url) {
      res.status(404).type('text/plain').send('This link has expired.');
      return;
    }
    res.redirect(302, url);
  });

  // A mail app's own unsubscribe button (List-Unsubscribe-Post): no page, no
  // sign-in, and always the same answer — it must not say whose key is real.
  router.post('/u/:campaignId', async (req, res) => {
    try {
      await leave(String(req.params.campaignId), keyOf(req.query.r));
    } catch (error) {
      logs.server.error('campaignTracking', 'leave', { error });
    }
    res.status(200).type('text/plain').send('OK');
  });

  // The same address opened as a page, for the mail apps that do that instead.
  router.get('/u/:campaignId', async (req, res) => {
    const url = await unsubscribeUrl(String(req.params.campaignId), keyOf(req.query.r));
    if (!url) {
      res.status(404).type('text/plain').send('This link has expired.');
      return;
    }
    res.redirect(302, url);
  });

  return router;
}
