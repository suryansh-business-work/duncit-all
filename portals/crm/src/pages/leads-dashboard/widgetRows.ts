import type { Theme } from '@mui/material/styles';
import type { Translate } from '@duncit/shell';
import { CRM_LEADS_DASH_WHATSAPP, crmLeadsDashShare, type CrmLeadsDashWordedGroup, type CrmStageTone } from '@duncit/utils';
import type { DashboardSlice, LeadsDashboard } from '../../api/leadsDashboard.gql';
import { stageColours } from '../../lib/stageTone';
import type { BarRow } from './SliceBars';
import type { DoughnutSlice } from './SliceDoughnut';
import { sliceLabel, typeColour } from './dashboardInput';

/**
 * The dashboard's answer turned into chart rows: each slice's words and
 * colour. Colours follow what a slice means (overdue is red, won is green) and
 * stay the same whatever else the filters leave in.
 */

type Paint = (theme: Theme) => string;
const muted: Paint = (theme) => theme.palette.text.secondary;
const tone = (palette: 'primary' | 'secondary' | 'info' | 'success' | 'warning' | 'error'): Paint => (theme) => theme.palette[palette].main;

const PRIORITY: Readonly<Record<string, Paint>> = { High: tone('error'), Medium: tone('warning'), Low: tone('info') };
const BAND: Readonly<Record<string, Paint>> = { B0: tone('error'), B1: tone('warning'), B2: tone('info'), B3: tone('primary'), B4: tone('success') };
const FOLLOW_UP: Readonly<Record<string, Paint>> = { OVERDUE: tone('error'), TODAY: tone('warning'), UPCOMING: tone('success') };
const WA_STAGE: Readonly<Record<string, Paint>> = { CONVERTED: tone('success'), NOT_INTERESTED: tone('error'), INTERESTED: tone('primary'), REPLIED: tone('info') };

/** A slice's colour from its group's map; a key the map does not name (blank, others, a new value) is muted. */
const paint = (theme: Theme, map: Readonly<Record<string, Paint>>, key: string): string => (map[key] ?? muted)(theme);

export function sliceRows(
  t: Translate,
  theme: Theme,
  slices: readonly DashboardSlice[],
  options: { group?: CrmLeadsDashWordedGroup; colours?: Readonly<Record<string, Paint>>; colour?: Paint } = {}
): BarRow[] {
  return slices.map((slice) => ({
    key: slice.key,
    label: sliceLabel(t, slice.key, options.group),
    count: slice.count,
    colour: options.colours ? paint(theme, options.colours, slice.key) : (options.colour ?? tone('primary'))(theme),
  }));
}

export const doughnutOf = (rows: readonly BarRow[]): DoughnutSlice[] => rows.map(({ key, label, count, colour }) => ({ key, label, count, colour }));

/** Every lead type's leads, then the WhatsApp leads when they are counted. */
export function typeSlices(t: Translate, theme: Theme, dashboard: LeadsDashboard): DoughnutSlice[] {
  const rows: Array<{ key: string; count: number }> = dashboard.by_type.map((row) => ({ key: row.entity_type, count: row.total }));
  if (dashboard.whatsapp) rows.push({ key: CRM_LEADS_DASH_WHATSAPP, count: dashboard.whatsapp.total });
  return rows.map(({ key, count }) => ({ key, count, label: t(`crmLeadsDash.type.${key}`), colour: typeColour(theme, key) }));
}

/** Where leads stand, each stage in its own colour; a status that is no longer a stage is drawn neutral. */
export function stageRows(t: Translate, theme: Theme, dashboard: LeadsDashboard): BarRow[] {
  return dashboard.stages.map((stage) => ({
    key: stage.name,
    label: sliceLabel(t, stage.name),
    count: stage.count,
    colour: stageColours(theme, stage.tone as CrmStageTone).fill,
  }));
}

/** How many leads carry each kind of contact detail, as a share of every lead. */
export function contactRows(t: Translate, theme: Theme, dashboard: LeadsDashboard): BarRow[] {
  const total = dashboard.totals.total;
  const { with_phone, with_email, with_instagram, with_website } = dashboard.contact;
  const rows: Array<[string, number]> = [
    ['phone', with_phone],
    ['email', with_email],
    ['instagram', with_instagram],
    ['website', with_website],
  ];
  return rows.map(([key, count]) => ({
    key,
    count,
    label: t(`crmLeadsDash.contact.${key}`),
    colour: theme.palette.info.main,
    caption: t('crmLeadsDash.contact.share', { vars: { count, total, percent: crmLeadsDashShare(count, total) ?? 0 } }),
  }));
}

export const COLOURS = { PRIORITY, BAND, FOLLOW_UP, WA_STAGE, secondary: tone('secondary'), info: tone('info'), primary: tone('primary') };
