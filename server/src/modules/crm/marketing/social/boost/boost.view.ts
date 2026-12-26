import { analyseBoost } from './boost.analysis';
import type { SocialBoostDoc } from './boost.model';
import type { BoostSegment, BoostViewStatus } from './boost.types';

const iso = (value: Date | null | undefined) => (value ? new Date(value).toISOString() : null);

export const viewStatus = (doc: Pick<SocialBoostDoc, 'status' | 'end_at'>, now = new Date()): BoostViewStatus =>
  doc.status === 'ACTIVE' && doc.end_at && new Date(doc.end_at) <= now ? 'ENDED' : doc.status;

/** What a boost may spend in all its days together. */
export const totalOf = (doc: Pick<SocialBoostDoc, 'daily_budget' | 'days' | 'total_budget'>): number => doc.total_budget ?? doc.daily_budget * doc.days;

export function boostView(doc: SocialBoostDoc, now = new Date()) {
  const status = viewStatus(doc, now);
  const segments: BoostSegment[] = (doc.segments ?? []).map((s) => ({
    kind: s.kind,
    label: s.label,
    spend: s.spend,
    impressions: s.impressions,
    reach: s.reach,
    link_clicks: s.link_clicks,
  }));
  const metrics = doc.metrics ?? null;
  const analysis = analyseBoost(
    {
      status,
      goal: doc.goal,
      currency: doc.currency,
      daily_budget: doc.daily_budget,
      activated_at: doc.activated_at ? new Date(doc.activated_at) : null,
      delivery_status: doc.delivery_status,
      review_feedback: doc.review_feedback,
      metrics,
      segments,
    },
    now
  );
  return {
    id: String(doc._id),
    account_name: doc.account_name,
    permalink: doc.permalink,
    caption: doc.caption,
    goal: doc.goal,
    link_url: doc.link_url,
    daily_budget: doc.daily_budget,
    days: doc.days,
    total_budget: totalOf(doc),
    currency: doc.currency,
    city_names: (doc.cities ?? []).map((city) => city.name).join(', '),
    age_min: doc.age_min,
    age_max: doc.age_max,
    status,
    error: doc.error,
    created_at: iso(doc.created_at),
    activated_at: iso(doc.activated_at),
    end_at: iso(doc.end_at),
    delivery_status: doc.delivery_status,
    read_at: iso(doc.read_at),
    read_error: doc.read_error,
    spend: metrics?.spend ?? 0,
    impressions: metrics?.impressions ?? 0,
    reach: metrics?.reach ?? 0,
    link_clicks: metrics?.link_clicks ?? 0,
    frequency: metrics?.frequency ?? 0,
    segments,
    ...analysis,
  };
}
