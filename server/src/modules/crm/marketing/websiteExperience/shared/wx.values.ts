import { inSequence } from '@utils/in-sequence';
import { isTrustedMediaUrl } from '@utils/url';
import { PAGE_INK, READABLE, contrast, isHex } from './wx.color';
import { NO_MARKUP, hasMarkup } from './wx.content';
import type { WxIssues } from './wx.errors';
import { linkProblem } from './wx.links';
import { isFieldShown } from './wx.registry';
import type { WxComponentDef, WxFieldDef, WxSection, WxValue, WxValues } from './wx.types';

/**
 * Holds a component's values to its registry entry: unknown values are
 * refused, each is cast to what it is, and what is not asked for right now (a
 * countdown that is off) is left out of what is stored.
 */

type Raw = Record<string, unknown>;
type Read = (raw: unknown, field: WxFieldDef, at: string, issues: WxIssues) => WxValue | Promise<WxValue>;

const VIDEO_PATH = /\.(?:mp4|webm|m4v)(?:$|\?)/i;
const SLUG = /^[a-z\d]+(?:-[a-z\d]+)*$/;

const words = (raw: unknown): string => (typeof raw === 'string' ? raw.trim() : '');

const readText: Read = (raw, field, at, issues) => {
  const text = words(raw);
  if (field.max_length && text.length > field.max_length) issues.add(at, `At most ${field.max_length} characters; this has ${text.length}.`);
  if (hasMarkup(text)) issues.add(at, NO_MARKUP);
  return text || null;
};

const readLink: Read = async (raw, field, at, issues) => {
  const link = words(raw);
  if (!link) return null;
  if (field.max_length && link.length > field.max_length) issues.add(at, `At most ${field.max_length} characters.`);
  const problem = await linkProblem(link);
  if (problem) issues.add(at, problem);
  return link;
};

const readImage: Read = (raw, _field, at, issues) => {
  const url = words(raw);
  if (!url) return null;
  if (!isTrustedMediaUrl(url)) issues.add(at, 'Use an uploaded picture: an https address on the Duncit media store.');
  else if (VIDEO_PATH.test(url)) issues.add(at, 'This is a video; a picture is needed.');
  return url;
};

const readVideo: Read = (raw, _field, at, issues) => {
  const url = words(raw);
  if (!url) return null;
  if (!isTrustedMediaUrl(url) || !VIDEO_PATH.test(url)) issues.add(at, 'Use an uploaded MP4 or WebM video on the Duncit media store.');
  return url;
};

const readColor: Read = (raw, _field, at, issues) => {
  const color = words(raw).toUpperCase();
  if (!color) return null;
  if (!isHex(color)) issues.add(at, `"${color}" is not a colour like #F82C2E.`);
  return color;
};

const readColors: Read = (raw, field, at, issues) => {
  const list = Array.isArray(raw) ? raw.map((one) => words(one).toUpperCase()).filter(Boolean) : [];
  if (field.max && list.length > field.max) issues.add(at, `At most ${field.max} colours.`);
  const wrong = list.find((color) => !isHex(color));
  if (wrong) issues.add(at, `"${wrong}" is not a colour like #F82C2E.`);
  return list.length > 0 ? list : null;
};

const readNumber: Read = (raw, field, at, issues) => {
  if (raw === null || raw === undefined || raw === '') return null;
  const number = Number(raw);
  if (!Number.isFinite(number)) {
    issues.add(at, 'Must be a number.');
    return null;
  }
  if (field.min !== undefined && number < field.min) issues.add(at, `At least ${field.min}.`);
  if (field.max !== undefined && number > field.max) issues.add(at, `At most ${field.max}.`);
  return number;
};

const readMoment: Read = (raw, _field, at, issues) => {
  const text = words(raw);
  if (!text) return null;
  const moment = new Date(text);
  if (Number.isNaN(moment.getTime())) {
    issues.add(at, 'Must be a date and time (ISO 8601).');
    return null;
  }
  return moment.toISOString();
};

const readEnum: Read = (raw, field, at, issues) => {
  const value = words(raw);
  if (!value) return null;
  if (!field.options?.includes(value)) issues.add(at, `One of ${field.options?.join(', ')}.`);
  return value;
};

const readEnumList: Read = (raw, field, at, issues) => {
  const list = [...new Set(Array.isArray(raw) ? raw.map(words).filter(Boolean) : [])];
  const wrong = list.find((value) => !field.options?.includes(value));
  if (wrong) issues.add(at, `"${wrong}" is not one of ${field.options?.join(', ')}.`);
  if (field.max && list.length > field.max) issues.add(at, `At most ${field.max}.`);
  return list.length > 0 ? list : null;
};

const readSlug: Read = (raw, field, at, issues) => {
  const slug = words(raw).toLowerCase();
  if (!slug) return null;
  if (!SLUG.test(slug)) issues.add(at, 'Lower-case letters, numbers and single hyphens only.');
  if (field.max_length && slug.length > field.max_length) issues.add(at, `At most ${field.max_length} characters.`);
  return slug;
};

const SECTION_HEADING = 90;
const SECTION_BODY = 800;

function readSection(raw: Raw, at: string, issues: WxIssues): WxSection {
  const heading = words(raw.heading);
  const body = words(raw.body);
  const image_url = words(raw.image_url);
  if (!heading && !body && !image_url) issues.need(at, 'A section needs a heading, a paragraph or a picture.');
  if (heading.length > SECTION_HEADING) issues.add(`${at}.heading`, `At most ${SECTION_HEADING} characters.`);
  if (body.length > SECTION_BODY) issues.add(`${at}.body`, `At most ${SECTION_BODY} characters.`);
  if (hasMarkup(heading) || hasMarkup(body)) issues.add(at, NO_MARKUP);
  if (image_url && !isTrustedMediaUrl(image_url)) issues.add(`${at}.image_url`, 'Use an uploaded picture on the Duncit media store.');
  return { heading, body, image_url };
}

const readSections: Read = (raw, field, at, issues) => {
  const list = Array.isArray(raw) ? raw : [];
  if (field.max && list.length > field.max) issues.add(at, `At most ${field.max} sections.`);
  const sections = list.map((one, index) => readSection((one ?? {}) as Raw, `${at}[${index}]`, issues));
  return sections.length > 0 ? sections : null;
};

const READERS: Readonly<Record<WxFieldDef['type'], Read>> = {
  TEXT: readText,
  LONG_TEXT: readText,
  LINK: readLink,
  IMAGE: readImage,
  VIDEO: readVideo,
  COLOR: readColor,
  COLORS: readColors,
  NUMBER: readNumber,
  BOOLEAN: (raw) => raw === true,
  DATETIME: readMoment,
  ENUM: readEnum,
  ENUM_LIST: readEnumList,
  SLUG: readSlug,
  SECTIONS: readSections,
};

const sent = (raw: Raw): [string, unknown][] => Object.entries(raw).filter(([, value]) => value !== null && value !== undefined);

export function refuseUnknown(def: WxComponentDef, raw: Raw, at: string, issues: WxIssues): void {
  for (const [key] of sent(raw)) {
    if (!def.fields.some((field) => field.key === key)) issues.add(`${at}.${key}`, `${def.type} does not take ${key}.`);
  }
}

/** A colour the website itself keeps writing on must leave its words readable. */
function checkPageColors(values: WxValues, at: string, issues: WxIssues): void {
  for (const mode of ['light', 'dark'] as const) {
    const color = values[`${mode}_background`];
    if (typeof color === 'string' && isHex(color) && contrast(color, PAGE_INK[mode]) < READABLE) {
      issues.need(`${at}.${mode}_background`, `The website’s words cannot be read on ${color} in the ${mode} theme.`);
    }
  }
}

function checkReadable(values: WxValues, at: string, issues: WxIssues): void {
  const { background_color: surface, text_color: ink } = values;
  if (typeof surface === 'string' && typeof ink === 'string' && isHex(surface) && isHex(ink) && contrast(surface, ink) < READABLE) {
    issues.need(`${at}.text_color`, `${ink} cannot be read on ${surface} (${contrast(surface, ink).toFixed(1)}:1; 4.5:1 is needed).`);
  }
  checkPageColors(values, at, issues);
}

/** What a form must ask for its answers to become a lead. */
function checkForm(values: WxValues, at: string, issues: WxIssues): void {
  const asked = values.form_fields;
  if (!Array.isArray(asked)) return;
  const fields = asked as string[];
  if (!fields.includes('EMAIL') && !fields.includes('PHONE')) issues.need(`${at}.form_fields`, 'Ask for EMAIL or PHONE, or nobody can be answered.');
  if (values.lead_type === 'GENERAL' && !fields.includes('EMAIL')) issues.need(`${at}.form_fields`, 'A contact enquiry needs EMAIL.');
  if (values.lead_type === 'VENUE_LEAD' && !(fields.includes('CITY') && fields.includes('ADDRESS'))) {
    issues.need(`${at}.form_fields`, 'A venue lead needs CITY and ADDRESS.');
  }
}

async function readAll(def: WxComponentDef, raw: Raw, at: string, issues: WxIssues): Promise<WxValues> {
  const entries = await inSequence(def.fields, async (field) => {
    const given = raw[field.key];
    const value = given === undefined || given === null ? (field.default ?? null) : await READERS[field.type](given, field, `${at}.${field.key}`, issues);
    return [field.key, value] as const;
  });
  return Object.fromEntries(entries);
}

const isMissing = (value: WxValue | undefined): boolean => value === null || value === undefined || value === '' || (Array.isArray(value) && value.length === 0);

/** A component's values, checked. Every mistake lands in `issues` under `at`. */
export async function readValues(def: WxComponentDef, raw: Raw, at: string, issues: WxIssues): Promise<WxValues> {
  refuseUnknown(def, raw, at, issues);
  const all = await readAll(def, raw, at, issues);
  const kept: WxValues = {};
  for (const field of def.fields) {
    if (!isFieldShown(field, all, def.fields)) continue;
    const value = all[field.key];
    if (field.required && isMissing(value)) issues.need(`${at}.${field.key}`, 'This is needed.');
    if (!isMissing(value)) kept[field.key] = value;
  }
  checkReadable(kept, at, issues);
  checkForm(kept, at, issues);
  return kept;
}

/** What an override may change: what visitors read, see and press, never what the component is. */
const OVERRIDABLE_GROUPS = new Set(['CONTENT', 'ACTION', 'MEDIA', 'APPEARANCE']);

/** Values that replace some of a component's own, on one website or in one variant. */
export async function readOverride(def: WxComponentDef, raw: Raw, base: WxValues, at: string, issues: WxIssues): Promise<WxValues> {
  refuseUnknown(def, raw, at, issues);
  const fields = def.fields.filter((field) => raw[field.key] !== null && raw[field.key] !== undefined);
  for (const { key, group } of fields) {
    if (!OVERRIDABLE_GROUPS.has(group)) issues.add(`${at}.${key}`, `${key} is the same everywhere; only words, pictures, buttons and looks can differ.`);
  }
  const entries = await inSequence(
    fields.filter((field) => OVERRIDABLE_GROUPS.has(field.group)),
    async (field) => [field.key, await READERS[field.type](raw[field.key], field, `${at}.${field.key}`, issues)] as const
  );
  const kept: WxValues = Object.fromEntries(entries.filter(([, value]) => !isMissing(value)));
  checkReadable({ ...base, ...kept }, at, issues);
  return kept;
}
