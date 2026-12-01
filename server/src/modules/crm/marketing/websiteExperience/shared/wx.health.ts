import { isoOrNull } from './wx.content';
import { dayOf } from './wx.figures';
import { WxHealthModel, type WxHealthDoc } from './wx.models';
import { allSites, type WxSiteDef } from './wx.sites';

/** Whether each website's slots were seen lately, and what failed to draw today. */

const WEEK_MS = 7 * 86_400_000;

type Stored = Omit<WxHealthDoc, 'slots'> & { slots?: Record<string, Date> };

function siteHealth(site: WxSiteDef, stored: Stored | undefined, now: Date) {
  const today = stored?.day === dayOf(now) ? stored : undefined;
  const seen = (placement: string): string | null => {
    const at = stored?.slots?.[placement];
    return at && now.getTime() - at.getTime() < WEEK_MS ? at.toISOString() : null;
  };
  return {
    site: site.site,
    loads_today: today?.loads ?? 0,
    render_errors_today: today?.render_errors ?? 0,
    last_error: stored?.last_error ?? '',
    last_error_at: isoOrNull(stored?.last_error_at),
    slots: site.placements.map(({ placement }) => ({ placement, last_seen_at: seen(placement) })),
  };
}

export async function healthOf(now = new Date()) {
  const stored = await WxHealthModel.find({}).lean<Stored[]>();
  return allSites().map((site) => siteHealth(site, stored.find((one) => one.site === site.site), now));
}
