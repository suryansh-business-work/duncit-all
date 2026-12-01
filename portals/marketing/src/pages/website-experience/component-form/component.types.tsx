import { z } from 'zod';
import { isHexColor, isUrlSlug } from '@duncit/regex';
import { AA_TEXT, contrastRatio } from '@duncit/theme';
import { fallbackT, type Translate } from '@duncit/shell';
import { canClose, hasFrequency, isFilled, shownFields, triggersAt } from '../registry';
import type { ComponentDef, ComponentValues, FieldDef, FieldValue, FieldValues, OverrideValues, Registry } from '../types';

/**
 * A component's rules, built from the registry: each field's own Zod schema,
 * and the few things that hold between fields. The server holds every save to
 * the same registry and refuses whatever this lets through.
 */

export interface ComponentRules {
  registry: Registry;
  /** Off while a draft is saved: what is missing is only asked for before visitors see it. */
  complete: boolean;
}

/** One thing to fix, where it stands in the form. */
export interface Problem {
  path: (string | number)[];
  message: string;
}

export const LIMITS = {
  components: 12,
  pages: 20,
  sectionHeading: 90,
  sectionBody: 800,
  delay: [1, 600],
  scroll: [1, 100],
  hours: [1, 2160],
  views: [0, 100],
} as const;

const HEX_LENGTH = 7;

/** `#RRGGBB`: the short form is not stored. */
const isColor = (value: string): boolean => isHexColor(value.trim()) && value.trim().length === HEX_LENGTH;

/** A path or an anchor on the same website, or an address with its scheme. The server decides which hosts are allowed. */
export function isLink(value: string): boolean {
  const link = value.trim();
  if (link.startsWith('#') || link.startsWith('mailto:') || link.startsWith('tel:')) return true;
  if (link.startsWith('/')) return !link.startsWith('//');
  return link.startsWith('https://') && URL.canParse(link);
}

/** `/about`, `/blog/*` or `/*`. */
export const isPagePattern = (path: string): boolean => path.startsWith('/') && !path.startsWith('//') && !path.includes(' ');

const isWhole = (value: string, [min, max]: readonly [number, number]): boolean => value.trim() !== '' && Number.isInteger(Number(value)) && Number(value) >= min && Number(value) <= max;

const isMoment = (value: string): boolean => !Number.isNaN(new Date(value).getTime());

/** An empty field is never wrong, only missing. */
const text = (t: Translate, field: FieldDef, test?: (value: string) => boolean, message = '') => {
  const words = z.string().trim();
  const held = field.max_length ? words.max(field.max_length, t('marketing.websiteExperience.error.tooLong', { vars: { max: String(field.max_length) } })) : words;
  return test ? held.refine((value) => value === '' || test(value), message) : held;
};

const list = (t: Translate, field: FieldDef) => {
  const entries = z.array(z.string());
  return field.max ? entries.max(field.max, t('marketing.websiteExperience.error.tooMany', { vars: { max: String(field.max) } })) : entries;
};

const inRange = (field: FieldDef) => (value: string) => Number.isFinite(Number(value)) && Number(value) >= (field.min ?? -Infinity) && Number(value) <= (field.max ?? Infinity);

function sectionsSchema(t: Translate, field: FieldDef) {
  const tooLong = (max: number) => t('marketing.websiteExperience.error.tooLong', { vars: { max: String(max) } });
  const section = z.object({
    heading: z.string().trim().max(LIMITS.sectionHeading, tooLong(LIMITS.sectionHeading)),
    body: z.string().trim().max(LIMITS.sectionBody, tooLong(LIMITS.sectionBody)),
    image_url: z.string(),
  });
  return z.array(section).max(field.max ?? Infinity, t('marketing.websiteExperience.error.tooMany', { vars: { max: String(field.max) } }));
}

/** What one value may hold. */
export function fieldSchema(field: FieldDef, t: Translate = fallbackT): z.ZodType {
  switch (field.type) {
    case 'BOOLEAN':
      return z.boolean();
    case 'LINK':
      return text(t, field, isLink, t('marketing.websiteExperience.error.link'));
    case 'COLOR':
      return text(t, field, isColor, t('marketing.websiteExperience.error.color'));
    case 'SLUG':
      return text(t, field, isUrlSlug, t('marketing.websiteExperience.error.slug'));
    case 'DATETIME':
      return text(t, field, isMoment, t('marketing.websiteExperience.error.moment'));
    case 'NUMBER':
      return text(t, field, inRange(field), t('marketing.websiteExperience.error.number'));
    case 'COLORS':
      return list(t, field).refine((colors) => colors.every(isColor), t('marketing.websiteExperience.error.color'));
    case 'ENUM_LIST':
      return list(t, field);
    case 'SECTIONS':
      return sectionsSchema(t, field);
    default:
      return text(t, field);
  }
}

const problemsIn = (schema: z.ZodType, value: unknown, path: Problem['path']): Problem[] => {
  const read = schema.safeParse(value);
  return read.success ? [] : read.error.issues.map((issue) => ({ path: [...path, ...issue.path.map((part) => (typeof part === 'number' ? part : String(part)))], message: issue.message }));
};

function valueProblems(def: ComponentDef, values: FieldValues, complete: boolean, t: Translate): Problem[] {
  return shownFields(def, values).flatMap((field) => {
    const value = values[field.key];
    if (complete && field.required && !isFilled(value)) return [{ path: ['values', field.key], message: t('marketing.websiteExperience.error.required') }];
    return problemsIn(fieldSchema(field, t), value, ['values', field.key]);
  });
}

const isText = (value: FieldValue | undefined): value is string => typeof value === 'string';

/** Words on their own surface have to be readable (WCAG 1.4.3). */
function contrastProblems(values: FieldValues, t: Translate): Problem[] {
  const { theme, background_color: surface, text_color: ink } = values;
  if (theme !== 'CUSTOM' || !isText(surface) || !isText(ink) || !isColor(surface) || !isColor(ink)) return [];
  const ratio = contrastRatio(surface, ink);
  return ratio >= AA_TEXT ? [] : [{ path: ['values', 'text_color'], message: t('marketing.websiteExperience.error.contrast', { vars: { ratio: ratio.toFixed(1) } }) }];
}

/** What a form must ask for its answers to become a lead. */
function formProblem(asked: readonly unknown[], leadType: FieldValue | undefined, t: Translate): string | null {
  if (!asked.includes('EMAIL') && !asked.includes('PHONE')) return t('marketing.websiteExperience.error.formContact');
  if (leadType === 'GENERAL' && !asked.includes('EMAIL')) return t('marketing.websiteExperience.error.formGeneral');
  if (leadType === 'VENUE_LEAD' && !(asked.includes('CITY') && asked.includes('ADDRESS'))) return t('marketing.websiteExperience.error.formVenue');
  return null;
}

function formProblems(def: ComponentDef, values: FieldValues, t: Translate): Problem[] {
  const asked = values.form_fields;
  const asks = shownFields(def, values).some((field) => field.key === 'form_fields');
  const message = asks && Array.isArray(asked) && asked.length > 0 ? formProblem(asked, values.lead_type, t) : null;
  return message ? [{ path: ['values', 'form_fields'], message }] : [];
}

/** The values one website or one variant holds otherwise. */
export function overrideProblems(def: ComponentDef, values: FieldValues, t: Translate): Problem[] {
  return def.fields.filter((field) => field.key in values).flatMap((field) => problemsIn(fieldSchema(field, t), values[field.key], [field.key]));
}

const siteProblems = (def: ComponentDef, overrides: readonly OverrideValues[], t: Translate): Problem[] =>
  overrides.flatMap((override, index) => overrideProblems(def, override.values, t).map((problem) => ({ ...problem, path: ['site_overrides', index, 'values', ...problem.path] })));

const between = (t: Translate, [min, max]: readonly [number, number]): string => t('marketing.websiteExperience.error.between', { vars: { min: String(min), max: String(max) } });

/** The numbers that are asked for where the component is and as its rules stand. */
function ruleProblems(component: ComponentValues, def: ComponentDef, t: Translate): Problem[] {
  const trigger = triggersAt(def, component.placement).includes(component.trigger) ? component.trigger : 'IMMEDIATE';
  const numbers: { key: 'delay_seconds' | 'scroll_percent' | 'frequency_hours' | 'max_views' | 'dismiss_hours'; asked: boolean; range: readonly [number, number] }[] = [
    { key: 'delay_seconds', asked: trigger === 'DELAY', range: LIMITS.delay },
    { key: 'scroll_percent', asked: trigger === 'SCROLL', range: LIMITS.scroll },
    { key: 'frequency_hours', asked: hasFrequency(def) && component.frequency === 'ONCE_PER_PERIOD', range: LIMITS.hours },
    { key: 'max_views', asked: hasFrequency(def), range: LIMITS.views },
    { key: 'dismiss_hours', asked: canClose(def, component.placement) && component.dismissible, range: LIMITS.hours },
  ];
  const wrong = numbers.filter(({ key, asked, range }) => asked && !isWhole(component[key], range));
  const devices = component.devices.length > 0 ? [] : [{ path: ['devices'], message: t('marketing.websiteExperience.error.device') }];
  return [...wrong.map(({ key, range }) => ({ path: [key], message: between(t, range) })), ...devices];
}

/** A list of pages the component, or the whole occasion, is kept to or kept off. */
export function pageProblems(key: 'pages' | 'exclude_pages', pages: readonly string[], t: Translate): Problem[] {
  if (pages.length > LIMITS.pages) return [{ path: [key], message: t('marketing.websiteExperience.error.tooMany', { vars: { max: String(LIMITS.pages) } }) }];
  return pages.every(isPagePattern) ? [] : [{ path: [key], message: t('marketing.websiteExperience.error.page') }];
}

/** Everything wrong with one component. A draft may miss things; what it holds still has to be right. */
export function componentProblems(component: ComponentValues, { registry, complete }: ComponentRules, t: Translate): Problem[] {
  const def = registry.get(component.type);
  if (!def) return [];
  return [
    ...valueProblems(def, component.values, complete, t),
    ...(complete ? [...contrastProblems(component.values, t), ...formProblems(def, component.values, t)] : []),
    ...siteProblems(def, component.site_overrides, t),
    ...ruleProblems(component, def, t),
    ...pageProblems('pages', component.pages, t),
    ...pageProblems('exclude_pages', component.exclude_pages, t),
  ];
}

/** One component of the form, held to its registry entry. */
export const componentSchema = (t: Translate, rules: ComponentRules) =>
  z.custom<ComponentValues>().superRefine((component, context) => {
    for (const problem of componentProblems(component, rules, t)) context.addIssue({ code: 'custom', ...problem });
  });

/** A number kept as it is typed. */
export const wholeNumber = (t: Translate, range: readonly [number, number]) => z.string().refine((value) => isWhole(value, range), between(t, range));
