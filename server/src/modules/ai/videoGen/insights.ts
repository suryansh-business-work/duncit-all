import { createHash, randomUUID } from 'node:crypto';
import type { Request } from 'express';
import { isLinkPreviewCrawler } from '@modules/crm/marketing/shortLink.crawler';
import { clientIpFrom, parseUserAgent } from '@modules/crm/marketing/shortLink.analytics';
import { ShortLinkModel } from '@modules/crm/marketing/shortLink.model';
import { consentFromRequest } from '@utils/consent';
import { VideoShareModel, VideoViewModel } from './share.model';
import { bounded, line } from './videoGen.shared';

/**
 * How a shared video is watched. A view is one press of play; what is kept of
 * it is how long it played and whether the button was pressed. Nothing names
 * the viewer: somebody who allowed analytics is counted by a hash that changes
 * every day, and somebody who did not is counted as a view only.
 */

const MAX_WATCHED_MS = 60 * 60_000;
/** Watching this much of the video, or pressing the button, is being engaged by it. */
const ENGAGED_SHARE = 0.5;
const QUARTERS = [0.25, 0.5, 0.75, 1] as const;
/** A player stops a little before its last frame. */
const END_SLACK_MS = 400;

type Req = Pick<Request, 'headers' | 'socket'>;

const header = (req: Req, name: string): string => {
  const raw = req.headers[name];
  return (Array.isArray(raw) ? raw[0] : raw) ?? '';
};

/** Today's hash of a consenting viewer; '' for anyone else. */
function visitorOf(req: Req): string {
  if (!consentFromRequest(req).analytics) return '';
  const ip = clientIpFrom(header(req, 'x-forwarded-for'), req.socket?.remoteAddress) ?? '';
  const day = new Date().toISOString().slice(0, 10);
  return createHash('sha256').update(`${day}|${ip}|${header(req, 'user-agent')}|video-watch`).digest('hex').slice(0, 32);
}

/** A press of play. Answers the view's key, or null for a page that is not public and for an unfurler. */
export async function startView(slug: string, req: Req): Promise<string | null> {
  const agent = header(req, 'user-agent');
  if (isLinkPreviewCrawler(agent)) return null;
  const share = await VideoShareModel.findOne({ slug: line(slug, 80), visibility: 'PUBLIC' }).select('_id');
  if (!share) return null;
  const key = randomUUID();
  await VideoViewModel.create({ share_id: String(share._id), key, visitor: visitorOf(req), device: parseUserAgent(agent).device_type });
  return key;
}

export interface ViewReport {
  view: string;
  watched_ms: number;
  furthest_ms: number;
  cta_clicked?: boolean | null;
}

/** What the player says as it goes. Figures only ever grow, so a late or repeated report changes nothing. */
export async function reportView(report: ViewReport): Promise<boolean> {
  const result = await VideoViewModel.updateOne(
    { key: line(report.view, 40) },
    {
      $max: {
        watched_ms: Math.round(bounded(report.watched_ms, 0, MAX_WATCHED_MS, 0)),
        furthest_ms: Math.round(bounded(report.furthest_ms, 0, MAX_WATCHED_MS, 0)),
        ...(report.cta_clicked ? { cta_clicked: true } : {}),
      },
    }
  );
  return result.matchedCount === 1;
}

interface Figures {
  views: number;
  watched: number;
  clicks: number;
  engaged: number;
  q25: number;
  q50: number;
  q75: number;
  q100: number;
  visitors: string[];
}

const reached = (ms: number) => ({ $sum: { $cond: [{ $gte: ['$furthest_ms', ms] }, 1, 0] } });

/** A share's figures. A rate with nothing to divide by is null, never 0. */
export async function insightsOf(shareId: string, durationMs: number, shortLinkId: string | null) {
  const marks = QUARTERS.map((quarter) => Math.max(1, Math.round(durationMs * quarter) - (quarter === 1 ? END_SLACK_MS : 0)));
  const [rows, link] = await Promise.all([
    VideoViewModel.aggregate<Figures>([
      { $match: { share_id: shareId } },
      {
        $group: {
          _id: null,
          views: { $sum: 1 },
          watched: { $sum: '$watched_ms' },
          clicks: { $sum: { $cond: ['$cta_clicked', 1, 0] } },
          engaged: { $sum: { $cond: [{ $or: ['$cta_clicked', { $gte: ['$watched_ms', Math.max(1, durationMs * ENGAGED_SHARE)] }] }, 1, 0] } },
          q25: reached(marks[0]),
          q50: reached(marks[1]),
          q75: reached(marks[2]),
          q100: reached(marks[3]),
          visitors: { $addToSet: '$visitor' },
        },
      },
    ]),
    shortLinkId ? ShortLinkModel.findById(shortLinkId).select('click_count').lean<{ click_count?: number }>() : null,
  ]);
  const found = rows[0];
  const views = found?.views ?? 0;
  const rate = (count: number): number | null => (views > 0 ? Math.round((count / views) * 1000) / 10 : null);
  return {
    views,
    /** Only the viewers who allowed analytics can be told apart. */
    known_viewers: (found?.visitors ?? []).filter(Boolean).length,
    link_clicks: link?.click_count ?? 0,
    cta_clicks: found?.clicks ?? 0,
    average_watch_ms: views > 0 ? Math.round((found?.watched ?? 0) / views) : null,
    engagement_rate: rate(found?.engaged ?? 0),
    completion_rate: rate(found?.q100 ?? 0),
    retention: views > 0 ? [found.q25, found.q50, found.q75, found.q100].map((count) => rate(count) ?? 0) : [],
  };
}
