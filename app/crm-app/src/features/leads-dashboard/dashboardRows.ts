import { formatDay } from '@duncit/datetime';
import {
  CRM_LEADS_DASH_WHATSAPP,
  crmLeadsDashShare,
  crmLeadsDashSliceKey,
  type CrmLeadsDashWordedGroup,
} from '@duncit/utils';

import type { BarRow } from '@/components/BarRows';
import { STAGE_TONE } from '@/features/leads-funnel/stageTone';
import type { Translate } from '@/i18n/fallback';
import type { LeadsDashboardData } from './useLeadsDashboard';

type Slice = { key: string; count: number };

/**
 * The dashboard's answer as the app's bar rows: each slice's words and its
 * theme colour — the colours the portal draws the same slices in (overdue
 * red, won green), so both read the same.
 */
export const MUTED = '$muted';
export const TYPE_COLOUR: Readonly<Record<string, string>> = {
  VENUE_LEAD: '$primary',
  HOST_LEAD: '$info',
  ECOMM_LEAD: '$warning',
  CREATOR_LEAD: '$secondary',
  COMMUNITY_LEAD: '$danger',
  [CRM_LEADS_DASH_WHATSAPP]: '$success',
};
export const PRIORITY: Readonly<Record<string, string>> = {
  High: '$danger',
  Medium: '$warning',
  Low: '$info',
};
export const BAND: Readonly<Record<string, string>> = {
  B0: '$danger',
  B1: '$warning',
  B2: '$info',
  B3: '$primary',
  B4: '$success',
};
export const FOLLOW_UP: Readonly<Record<string, string>> = {
  OVERDUE: '$danger',
  TODAY: '$warning',
  UPCOMING: '$success',
};
export const WA_STAGE: Readonly<Record<string, string>> = {
  CONVERTED: '$success',
  NOT_INTERESTED: '$danger',
  INTERESTED: '$primary',
  REPLIED: '$info',
};

/** A slice's words: the group's word, "Not set" / "Others" for the reserved keys, else the value itself. */
export function sliceLabel(t: Translate, key: string, group?: CrmLeadsDashWordedGroup): string {
  const words = crmLeadsDashSliceKey(key, group);
  return words ? t(words) : key;
}

/** One bar per slice, in its group's colour (a key the map does not name is muted), or one colour for all. */
export function sliceRows(
  t: Translate,
  slices: readonly Slice[],
  paint: Readonly<Record<string, string>> | string,
  group?: CrmLeadsDashWordedGroup,
): BarRow[] {
  return slices.map((slice) => {
    const label = sliceLabel(t, slice.key, group);
    const color = typeof paint === 'string' ? paint : (paint[slice.key] ?? MUTED);
    return {
      key: slice.key,
      label,
      segments: [{ key: 'count', value: slice.count, color }],
      description: `${label}: ${slice.count}`,
    };
  });
}

/** Every lead type, then the WhatsApp leads while they are counted. */
export function typeRows(t: Translate, dashboard: LeadsDashboardData): BarRow[] {
  const slices: Slice[] = dashboard.by_type.map((row) => ({
    key: row.entity_type,
    count: row.total,
  }));
  if (dashboard.whatsapp)
    slices.push({ key: CRM_LEADS_DASH_WHATSAPP, count: dashboard.whatsapp.total });
  return sliceRows(t, slices, TYPE_COLOUR, 'type');
}

/** Where leads stand, each stage in its tone; a tone this build does not know is muted. */
export function stageRows(dashboard: LeadsDashboardData): BarRow[] {
  return dashboard.stages.map((stage) => ({
    key: stage.name,
    label: stage.name,
    segments: [
      {
        key: 'count',
        value: stage.count,
        color: `$${(STAGE_TONE[stage.tone] ?? STAGE_TONE.NEUTRAL).edge}`,
      },
    ],
    description: `${stage.name}: ${stage.count}`,
  }));
}

/** Leads added per period, a part per lead type; the Won line's figure is in what a screen reader hears. */
export function trendRows(t: Translate, dashboard: LeadsDashboardData): BarRow[] {
  const won = t('crmLeadsDash.series.won');
  return dashboard.trend.map((point) => {
    const label = formatDay(point.period);
    return {
      key: point.period,
      label,
      segments: point.by_type.map((row) => ({
        key: row.entity_type,
        value: row.count,
        color: TYPE_COLOUR[row.entity_type] ?? MUTED,
      })),
      description: `${label}: ${point.total}. ${won}: ${point.won}`,
    };
  });
}

/** How many leads carry each kind of contact detail, shown as a share of every CRM lead. */
export function contactRows(t: Translate, dashboard: LeadsDashboardData): BarRow[] {
  const total = dashboard.totals.total;
  const { with_phone, with_email, with_instagram, with_website } = dashboard.contact;
  const counts: [string, number][] = [
    ['phone', with_phone],
    ['email', with_email],
    ['instagram', with_instagram],
    ['website', with_website],
  ];
  return counts.map(([key, count]) => {
    const label = t(`crmLeadsDash.contact.${key}`);
    const value = t('crmLeadsDash.contact.share', {
      vars: { count, total, percent: crmLeadsDashShare(count, total) ?? 0 },
    });
    return {
      key,
      label,
      value,
      segments: [{ key: 'count', value: count, color: '$info' }],
      description: `${label}: ${value}`,
    };
  });
}
