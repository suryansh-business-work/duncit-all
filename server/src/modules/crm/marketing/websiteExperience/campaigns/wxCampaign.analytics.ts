import { NO_FIGURES, dayRange, daysIn, figuresBy, type AnalyticsInput, type FigureFilter, type FigureRow } from '../shared/wx.figures';
import { siteDef, isSite } from '../shared/wx.sites';
import { WxCampaignModel, type WxCampaignDoc } from './wxCampaign.model';

const percent = (part: number, whole: number): number | null => (whole > 0 ? Math.round((part / whole) * 10_000) / 100 : null);

/** One slice's counts with the two rates marketers read. A rate nothing can be divided by is null, never 0. */
export function campaignFigures(row: FigureRow, label: string) {
  return {
    key: row._id,
    label,
    impressions: row.impressions,
    unique_impressions: row.unique_impressions,
    clicks: row.clicks,
    cta_clicks: row.cta_clicks,
    dismissals: row.dismissals,
    submissions: row.submissions,
    conversions: row.conversions,
    ctr: percent(row.clicks, row.impressions),
    conversion_rate: percent(row.conversions, row.unique_impressions),
  };
}

/** What each component id is, from the live and the working copies. */
function componentLabels(records: readonly WxCampaignDoc[], showCampaign: boolean): Map<string, string> {
  const labels = new Map<string, string>();
  for (const record of records) {
    for (const component of [...(record.live?.components ?? []), ...record.content.components]) {
      labels.set(component.id, showCampaign ? `${record.name}: ${component.type}` : component.type);
    }
  }
  return labels;
}

function variantLabels(records: readonly WxCampaignDoc[]): Map<string, string> {
  return new Map(records.flatMap((record) => record.content.variants.map((variant) => [variant.key, variant.name] as const)));
}

const siteLabel = (key: string): string => (isSite(key) ? siteDef(key).name : key);

export async function campaignAnalytics(input: AnalyticsInput | null | undefined) {
  const range = dayRange(input?.from, input?.to);
  const filter: FigureFilter = { kind: 'CAMPAIGN', id: input?.id, sites: input?.sites, ...range };
  const [totals, campaigns, sites, pages, devices, components, variants, days] = await Promise.all([
    figuresBy(filter, null),
    figuresBy(filter, 'entity_id'),
    figuresBy(filter, 'site'),
    figuresBy(filter, 'page'),
    figuresBy(filter, 'device'),
    figuresBy(filter, 'component_id'),
    figuresBy(filter, 'variant'),
    figuresBy(filter, 'day'),
  ]);
  const records = await WxCampaignModel.find({ _id: { $in: campaigns.map((row) => row._id) } }).lean<WxCampaignDoc[]>();
  const names = new Map(records.map((record) => [String(record._id), record.name]));
  const parts = componentLabels(records, !input?.id);
  const tests = variantLabels(records);
  const byDay = new Map(days.map((row) => [row._id, row]));
  const as = (rows: FigureRow[], label: (key: string) => string) => rows.map((row) => campaignFigures(row, label(row._id)));
  return {
    ...range,
    totals: campaignFigures(totals[0] ?? NO_FIGURES, ''),
    by_campaign: as(campaigns, (key) => names.get(key) ?? key),
    by_site: as(sites, siteLabel),
    by_page: as(pages, (key) => key),
    by_device: as(devices, (key) => key),
    by_component: as(components, (key) => parts.get(key) ?? key),
    // Visits outside a test have no variant, and are no part of the comparison.
    by_variant: as(variants.filter((row) => row._id !== ''), (key) => tests.get(key) ?? key),
    by_day: daysIn(range).map((day) => campaignFigures(byDay.get(day) ?? { ...NO_FIGURES, _id: day }, day)),
  };
}

/** The last 30 days in three numbers, for the overview. */
export async function campaignTotals() {
  const [row] = await figuresBy({ kind: 'CAMPAIGN', ...dayRange() }, null);
  return { impressions_30d: row?.impressions ?? 0, clicks_30d: row?.clicks ?? 0, conversions_30d: row?.conversions ?? 0 };
}
