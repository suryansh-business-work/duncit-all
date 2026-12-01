import { z } from 'zod';
import type { WebsiteOccasion, WebsiteOccasionInput, WebsiteOccasionRecurrence, WebsiteOccasionTemplate, WebsiteOccasionType } from '@duncit/gql-types';
import type { Translate } from '@duncit/shell';
import { pageProblems, type ComponentRules, type Problem } from '../../website-experience/component-form';
import { addProblems, componentsProblems, FIRST_PRIORITY, isBefore, recordShape, windowProblems } from '../../website-experience/editor/record.types';
import type { ExperienceFormValues, Registry } from '../../website-experience/types';
import { componentsFromApi, momentToApi, occasionComponentsToApi } from '../../website-experience/values';
import { RECURRENCES } from '../copy';

/** The dates of one coming year. */
export interface WindowValues {
  starts_at: string;
  ends_at: string;
}

export interface OccasionFormValues extends ExperienceFormValues {
  occasion_type: string;
  pages: string[];
  exclude_pages: string[];
  recurrence: WebsiteOccasionRecurrence;
  windows: WindowValues[];
}

export const EMPTY_WINDOW: WindowValues = { starts_at: '', ends_at: '' };

/** Most years that can be given one by one. */
export const MAX_WINDOWS = 15;

/** An occasion, rather than a season. */
const MAX_DAYS = 60;
const DAY_MS = 86_400_000;

const isMovable = (types: readonly WebsiteOccasionType[], key: string): boolean => types.some((type) => type.key === key && type.movable);

const required = (path: Problem['path'], t: Translate): Problem => ({ path, message: t('marketing.websiteExperience.error.required') });

/** One showing: it ends after it starts, and within two months. */
function showingProblems({ starts_at, ends_at }: WindowValues, at: Problem['path'], t: Translate): Problem[] {
  const crossed = windowProblems(starts_at, ends_at, at, t);
  if (crossed.length > 0) return crossed;
  const days = (new Date(ends_at).getTime() - new Date(starts_at).getTime()) / DAY_MS;
  return days > MAX_DAYS ? [{ path: at, message: t('marketing.websiteOccasions.form.tooManyDays', { vars: { days: String(MAX_DAYS) } }) }] : [];
}

const meet = (one: WindowValues, other: WindowValues): boolean => isBefore(one.starts_at, other.ends_at) && isBefore(other.starts_at, one.ends_at);

/** Each year's dates: both of them, in order, and over no other year's. */
function windowsProblems(windows: readonly WindowValues[], t: Translate): Problem[] {
  return windows.flatMap((window, index) => {
    const missing = [...(window.starts_at ? [] : [required(['windows', index, 'starts_at'], t)]), ...(window.ends_at ? [] : [required(['windows', index, 'ends_at'], t)])];
    if (missing.length > 0) return missing;
    const overlaps = windows.slice(0, index).some((earlier) => meet(window, earlier));
    const crossed = overlaps ? [{ path: ['windows', index, 'starts_at'], message: t('marketing.websiteOccasions.form.windowOverlaps') }] : [];
    return [...crossed, ...showingProblems(window, ['windows', index, 'ends_at'], t)];
  });
}

/** When it shows: one window, the same dates every year, or the dates of each year. */
function dateProblems({ recurrence, starts_at, ends_at, windows }: OccasionFormValues, t: Translate): Problem[] {
  if (recurrence === 'CUSTOM') {
    return windows.length === 0 ? [{ path: ['windows'], message: t('marketing.websiteOccasions.form.noWindows') }] : windowsProblems(windows, t);
  }
  const missing = [...(starts_at ? [] : [required(['starts_at'], t)]), ...(ends_at ? [] : [required(['ends_at'], t)])];
  if (missing.length > 0) return missing;
  const passed = recurrence === 'NONE' && isBefore(ends_at, new Date().toISOString());
  return passed ? [{ path: ['ends_at'], message: t('marketing.websiteExperience.error.endPassed') }] : showingProblems({ starts_at, ends_at }, ['ends_at'], t);
}

/** An occasion whose date moves cannot simply repeat: the dates of each year are given. */
function recurrenceProblems({ recurrence, occasion_type }: OccasionFormValues, types: readonly WebsiteOccasionType[], t: Translate): Problem[] {
  if (recurrence !== 'ANNUAL' || !isMovable(types, occasion_type)) return [];
  return [{ path: ['recurrence'], message: t('marketing.websiteOccasions.recurrence.movable') }];
}

/** An occasion, held to the registry. While a draft is kept (`complete` off) it may miss things. */
export const occasionSchema = (types: readonly WebsiteOccasionType[]) => (t: Translate, rules: ComponentRules) =>
  z
    .object({
      ...recordShape(t, rules),
      occasion_type: z.string().min(1, t('marketing.websiteExperience.error.required')),
      pages: z.array(z.string()),
      exclude_pages: z.array(z.string()),
      recurrence: z.enum(RECURRENCES),
      windows: z.array(z.object({ starts_at: z.string(), ends_at: z.string() })).max(MAX_WINDOWS, t('marketing.websiteExperience.error.tooMany', { vars: { max: String(MAX_WINDOWS) } })),
    })
    .superRefine((values, context) => {
      addProblems(context, componentsProblems(values, rules.complete, t));
      addProblems(context, recurrenceProblems(values, types, t));
      addProblems(context, pageProblems('pages', values.pages, t));
      addProblems(context, pageProblems('exclude_pages', values.exclude_pages, t));
      if (rules.complete) addProblems(context, dateProblems(values, t));
    });

/** A new occasion, blank or from a template. One whose date moves starts with the dates of each year to give. */
export function newOccasionValues(registry: Registry, timezone: string, types: readonly WebsiteOccasionType[], template?: WebsiteOccasionTemplate): OccasionFormValues {
  const occasion_type = template?.occasion_type ?? '';
  const movable = isMovable(types, occasion_type);
  return {
    name: template?.name ?? '',
    description: template?.description ?? '',
    occasion_type,
    sites: [],
    components: componentsFromApi(template?.components ?? [], registry, () => crypto.randomUUID()),
    pages: [],
    exclude_pages: [],
    starts_at: '',
    ends_at: '',
    timezone,
    recurrence: movable ? 'CUSTOM' : 'NONE',
    windows: movable ? [EMPTY_WINDOW] : [],
    priority: FIRST_PRIORITY,
  };
}

export function toOccasionValues(occasion: WebsiteOccasion, registry: Registry): OccasionFormValues {
  return {
    name: occasion.name,
    description: occasion.description,
    occasion_type: occasion.occasion_type,
    sites: [...occasion.sites],
    components: componentsFromApi(occasion.components, registry),
    pages: [...occasion.pages],
    exclude_pages: [...occasion.exclude_pages],
    starts_at: occasion.starts_at ?? '',
    ends_at: occasion.ends_at ?? '',
    timezone: occasion.timezone,
    recurrence: occasion.recurrence,
    windows: occasion.windows.map(({ starts_at, ends_at }) => ({ starts_at, ends_at })),
    priority: String(occasion.priority),
  };
}

/** The dates its kind of repeating has. A window that is not written yet is kept out of a draft. */
function datesToInput({ recurrence, starts_at, ends_at, windows }: OccasionFormValues): Pick<WebsiteOccasionInput, 'starts_at' | 'ends_at' | 'windows'> {
  if (recurrence === 'CUSTOM') return { starts_at: null, ends_at: null, windows: windows.filter((window) => window.starts_at && window.ends_at) };
  return { starts_at: momentToApi(starts_at), ends_at: momentToApi(ends_at), windows: [] };
}

export function toOccasionInput(values: OccasionFormValues, registry: Registry): WebsiteOccasionInput {
  return {
    name: values.name.trim(),
    description: values.description.trim(),
    occasion_type: values.occasion_type,
    sites: values.sites,
    components: occasionComponentsToApi(values.components, registry, values.sites),
    pages: values.pages,
    exclude_pages: values.exclude_pages,
    ...datesToInput(values),
    timezone: values.timezone,
    recurrence: values.recurrence,
    priority: Number(values.priority),
  };
}
