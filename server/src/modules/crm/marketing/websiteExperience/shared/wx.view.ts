import { getAppTimeZone } from '@utils/app-time';
import { auditActorName } from '@utils/audit-actor';
import { fromZonedTime } from 'date-fns-tz';
import { badInput } from './wx.errors';
import { isoOrNull } from './wx.content';
import type { WxVersionDoc } from './wx.models';
import { registryOf } from './wx.registry';
import { allSites, siteUrls } from './wx.sites';
import type { LiveWindow } from './wx.schedule';
import type { WxComponentDef, WxFieldDef, WxKind, WxSite, WxStatus } from './wx.types';

/** The shared pieces as the API answers them. */

export const versionView = async (version: WxVersionDoc) => ({
  version: version.version,
  name: version.name,
  note: version.note,
  published: version.published,
  saved_by: await auditActorName(version.saved_by),
  saved_at: isoOrNull(version.saved_at),
});

const fieldView = (field: WxFieldDef) => ({
  key: field.key,
  type: field.type,
  group: field.group,
  required: field.required === true,
  max_length: field.max_length ?? null,
  min: field.min ?? null,
  max: field.max ?? null,
  options: [...(field.options ?? [])],
  depends_on_field: field.depends_on?.field ?? null,
  depends_on_values: [...(field.depends_on?.values ?? [])],
  default_json: field.default === undefined ? null : JSON.stringify(field.default),
  help: field.help,
});

const componentDefView = (def: WxComponentDef) => ({ ...def, fields: def.fields.map(fieldView) });

export const componentsView = (kind: WxKind, type?: string | null) =>
  registryOf(kind)
    .filter((def) => !type || def.type === type)
    .map(componentDefView);

const goesIn = (placement: string): string[] =>
  [...registryOf('CAMPAIGN'), ...registryOf('OCCASION')].filter((def) => (def.placements as readonly string[]).includes(placement)).map((def) => def.type);

export async function sitesView() {
  const urls = await siteUrls();
  return allSites().map((site) => ({
    site: site.site,
    name: site.name,
    url: urls[site.site],
    pages: site.pages,
    placements: site.placements.map(({ placement, pages }) => ({ placement, pages, components: goesIn(placement) })),
  }));
}

export type CalendarEntry = ReturnType<typeof calendarEntry>;

/** The showings of a calendar, the first to start first. */
export const inOrder = (entries: CalendarEntry[]): CalendarEntry[] => [...entries].sort((a, b) => String(a.starts_at).localeCompare(String(b.starts_at)));

/** One showing on a calendar. */
export const calendarEntry = (record: { _id: unknown; name: string; sites: WxSite[] }, window: LiveWindow, status: WxStatus) => ({
  id: String(record._id),
  name: record.name,
  sites: record.sites,
  status,
  starts_at: isoOrNull(window.starts_at),
  ends_at: isoOrNull(window.ends_at),
});

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const MAX_CALENDAR_MS = 400 * 86_400_000;

/** Two days as moments: from the first midnight to the one after the last, on the application's clock. */
export function calendarDays(from: string, to: string): [Date, Date] {
  for (const [name, day] of [['from', from], ['to', to]] as const) {
    if (!DAY.test(day) || Number.isNaN(Date.parse(day))) throw badInput(name, 'A day as yyyy-mm-dd.');
  }
  const start = fromZonedTime(`${from}T00:00:00`, getAppTimeZone());
  const end = new Date(fromZonedTime(`${to}T00:00:00`, getAppTimeZone()).getTime() + 86_400_000);
  if (end <= start) throw badInput('to', 'The last day is before the first.');
  if (end.getTime() - start.getTime() > MAX_CALENDAR_MS) throw badInput('to', 'At most 400 days at once.');
  return [start, end];
}
