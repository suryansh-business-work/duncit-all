import express, { Router, type Request, type Response } from 'express';
import { GraphQLError } from 'graphql';
import { logs } from '@observability/log';
import { openPreview } from './wx.preview';
import { maxAge, publicConfig, publicLanding } from './wx.public';
import { isSite } from './wx.sites';
import type { WxKind } from './wx.types';

/**
 * What the four websites read. GET and cacheable, so a CDN and the browser can
 * keep an answer for a few seconds, never past the moment it changes. A website
 * that gets anything but a 200 shows itself as it was built.
 */

const text = (value: unknown): string => (typeof value === 'string' ? value : '');

const KINDS: ReadonlySet<string> = new Set<WxKind>(['CAMPAIGN', 'OCCASION']);
const isKind = (value: string): value is WxKind => KINDS.has(value);

const SLUG = /^[a-z\d-]{1,60}$/;

/** Answers with whatever `work` sends; a failure is logged and is a plain 503. */
async function answer(req: Request, res: Response, what: string, work: () => Promise<void>): Promise<void> {
  try {
    await work();
  } catch (error) {
    logs.server.error('websiteExperience', what, { error, site: text(req.query.site) });
    res.status(503).set('Cache-Control', 'no-store').json({ error: 'unavailable' });
  }
}

export function buildWebsiteExperienceRouter(): Router {
  const router = Router();

  router.get('/config', (req, res) =>
    answer(req, res, 'config', async () => {
      const site = text(req.query.site);
      if (!isSite(site)) {
        res.status(400).json({ error: 'unknown site' });
        return;
      }
      const config = await publicConfig(site, text(req.query.path) || '/');
      const age = maxAge(config);
      res.set('Cache-Control', age > 0 ? `public, max-age=${age}, s-maxage=${age}` : 'no-store').json(config);
    })
  );

  router.get('/landing', (req, res) =>
    answer(req, res, 'landing', async () => {
      const site = text(req.query.site);
      const kind = text(req.query.kind);
      const slug = text(req.query.slug);
      const page = isSite(site) && isKind(kind) && SLUG.test(slug) ? await publicLanding(site, kind, slug) : null;
      if (page) res.set('Cache-Control', 'public, max-age=15').json(page);
      else res.status(404).set('Cache-Control', 'no-store').json({ error: 'not found' });
    })
  );

  // A POST, so the token is in no log of addresses on this host.
  router.post('/preview', express.json({ limit: '8kb' }), (req, res) =>
    answer(req, res, 'preview', async () => {
      const body = (req.body ?? {}) as { token?: unknown; path?: unknown };
      res.set('Cache-Control', 'no-store').set('X-Robots-Tag', 'noindex');
      try {
        res.json(await openPreview(text(body.token), text(body.path) || '/'));
      } catch (error) {
        // Forged, expired, or something it showed is gone: one answer for all of them.
        if (!(error instanceof GraphQLError)) throw error;
        res.status(401).json({ error: 'expired' });
      }
    })
  );

  return router;
}
