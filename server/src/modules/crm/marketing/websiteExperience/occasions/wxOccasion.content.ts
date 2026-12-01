import { DEFAULT_APP_ZONE } from '@utils/app-time';
import { readComponents, readPatterns, type ComponentInput } from '../shared/wx.component';
import { readPriority, readText } from '../shared/wx.content';
import type { WxIssues } from '../shared/wx.errors';
import { isZone, occasionWindows, overlap, readMoment } from '../shared/wx.schedule';
import type { OccasionContent, WxRecurrence, WxSite, WxWindow } from '../shared/wx.types';
import { OCCASION_TYPES, isMovable, isOccasionType } from './wxOccasion.model';

/** An occasion as the API sends it. A field left out keeps its value; lists are replaced whole. */
export interface OccasionInput {
  name?: string | null;
  occasion_type?: string | null;
  description?: string | null;
  sites?: WxSite[] | null;
  components?: ComponentInput[] | null;
  pages?: string[] | null;
  exclude_pages?: string[] | null;
  starts_at?: string | null;
  ends_at?: string | null;
  timezone?: string | null;
  recurrence?: WxRecurrence | null;
  windows?: { starts_at: string; ends_at: string }[] | null;
  priority?: number | null;
}

export const OCCASION_LIMITS = { name: { min: 3, max: 80 }, description: 500, windows: 15, days: 60 } as const;

const DAY_MS = 86_400_000;

export const BLANK_OCCASION: OccasionContent = {
  name: '',
  occasion_type: 'CUSTOM',
  description: '',
  sites: [],
  components: [],
  pages: [],
  exclude_pages: [],
  starts_at: null,
  ends_at: null,
  timezone: DEFAULT_APP_ZONE,
  recurrence: 'NONE',
  windows: [],
  priority: 50,
};

function readWindows(raw: OccasionInput['windows'], current: readonly WxWindow[], issues: WxIssues): WxWindow[] {
  if (raw === null || raw === undefined) return [...current];
  if (raw.length > OCCASION_LIMITS.windows) issues.add('windows', `At most ${OCCASION_LIMITS.windows} dates.`);
  return raw.flatMap((one, index) => {
    const starts_at = readMoment(one.starts_at, null, `windows[${index}].starts_at`, issues);
    const ends_at = readMoment(one.ends_at, null, `windows[${index}].ends_at`, issues);
    return starts_at && ends_at ? [{ starts_at, ends_at }] : [];
  });
}

/** One showing: it ends after it starts, and is an occasion rather than a season. */
function checkWindow(window: WxWindow, at: string, issues: WxIssues): void {
  if (window.ends_at <= window.starts_at) issues.need(at, 'The end is before the start.');
  else if (window.ends_at.getTime() - window.starts_at.getTime() > OCCASION_LIMITS.days * DAY_MS) issues.need(at, `An occasion lasts at most ${OCCASION_LIMITS.days} days.`);
}

function checkRecurrence(content: OccasionContent, issues: WxIssues): void {
  if (content.recurrence === 'ANNUAL' && isMovable(content.occasion_type)) {
    issues.need('recurrence', 'The date of this occasion moves every year: use CUSTOM and give the dates of each year.');
  }
  if (content.recurrence === 'CUSTOM') {
    if (content.windows.length === 0) issues.need('windows', 'Give the dates of at least one year.');
    content.windows.forEach((window, index) => checkWindow(window, `windows[${index}]`, issues));
    const clash = content.windows.findIndex((window, index) => content.windows.slice(0, index).some((earlier) => overlap(window, earlier)));
    if (clash >= 0) issues.need(`windows[${clash}]`, 'Two of these dates overlap.');
    return;
  }
  if (!content.starts_at) issues.need('starts_at', 'This is needed.');
  if (!content.ends_at) issues.need('ends_at', 'This is needed.');
  if (content.starts_at && content.ends_at) checkWindow({ starts_at: content.starts_at, ends_at: content.ends_at }, 'ends_at', issues);
}

function checkDates(content: OccasionContent, issues: WxIssues): void {
  if (!isZone(content.timezone)) {
    issues.add('timezone', 'Not a time zone, such as Asia/Kolkata.');
    return;
  }
  checkRecurrence(content, issues);
  const windows = occasionWindows(content);
  const now = new Date();
  if (windows.length > 0 && windows.every((window) => window.ends_at <= now)) issues.need('ends_at', 'All of its dates have passed.');
}

/** The content after a change: `current` with everything `input` sends, checked as a whole. */
export async function readOccasion(input: OccasionInput, current: OccasionContent, issues: WxIssues): Promise<OccasionContent> {
  const sites = [...new Set(input.sites ?? current.sites)];
  const occasion_type = input.occasion_type ?? current.occasion_type;
  if (!isOccasionType(occasion_type)) issues.add('occasion_type', `One of ${OCCASION_TYPES.map((type) => type.key).join(', ')}.`);
  const content: OccasionContent = {
    name: input.name === null || input.name === undefined ? current.name : readText(input.name, OCCASION_LIMITS.name, 'name', issues),
    occasion_type,
    description: input.description === null || input.description === undefined ? current.description : readText(input.description, { max: OCCASION_LIMITS.description }, 'description', issues),
    sites,
    // What is kept is checked again: the websites may just have changed under it.
    components: await readComponents(input.components ?? current.components, sites, issues),
    pages: readPatterns(input.pages ?? current.pages, sites, 'pages', issues),
    exclude_pages: readPatterns(input.exclude_pages ?? current.exclude_pages, sites, 'exclude_pages', issues),
    starts_at: readMoment(input.starts_at, current.starts_at, 'starts_at', issues),
    ends_at: readMoment(input.ends_at, current.ends_at, 'ends_at', issues),
    timezone: input.timezone ?? current.timezone,
    recurrence: input.recurrence ?? current.recurrence,
    windows: readWindows(input.windows, current.windows, issues),
    priority: readPriority(input.priority, current.priority, issues),
  };
  checkDates(content, issues);
  return content;
}
