import { randomBytes } from 'node:crypto';
import { DEFAULT_APP_ZONE } from '@utils/app-time';
import { inSequence } from '@utils/in-sequence';
import { readComponents, type ComponentInput } from '../shared/wx.component';
import { readPriority, readText } from '../shared/wx.content';
import type { WxIssues } from '../shared/wx.errors';
import { componentDef } from '../shared/wx.registry';
import { isZone, readMoment } from '../shared/wx.schedule';
import { readOverride } from '../shared/wx.values';
import type { CampaignContent, WxComponent, WxGoal, WxObjective, WxSite, WxVariant } from '../shared/wx.types';

/** A campaign as the API sends it. A field left out keeps its value; lists are replaced whole. */
export interface CampaignInput {
  name?: string | null;
  description?: string | null;
  objective?: WxObjective | null;
  sites?: WxSite[] | null;
  components?: ComponentInput[] | null;
  variants?: VariantInput[] | null;
  starts_at?: string | null;
  ends_at?: string | null;
  timezone?: string | null;
  priority?: number | null;
  utm_campaign?: string | null;
  goal?: WxGoal | null;
}

export interface VariantInput {
  key: string;
  name: string;
  weight: number;
  overrides?: { component_id: string; values: Record<string, unknown> }[] | null;
}

export const CAMPAIGN_LIMITS = {
  name: { min: 3, max: 80 },
  description: 500,
  utm: 80,
  variants: 4,
} as const;

const VARIANT_KEYS = ['A', 'B', 'C', 'D'] as const;
const UTM = /^[a-z\d]+(?:[-_][a-z\d]+)*$/;

/** A name as a tag, with a few random letters so two campaigns of one name differ. */
export function utmFrom(name: string): string {
  const words = name.toLowerCase().match(/[a-z\d]+/g) ?? ['campaign'];
  return `${words.slice(0, 6).join('-').slice(0, 60)}-${randomBytes(3).toString('hex')}`;
}

export const BLANK_CAMPAIGN: CampaignContent = {
  name: '',
  description: '',
  objective: 'OTHER',
  sites: [],
  components: [],
  variants: [],
  winner_variant: null,
  starts_at: null,
  ends_at: null,
  timezone: DEFAULT_APP_ZONE,
  priority: 50,
  utm_campaign: '',
  goal: 'CTA_CLICK',
};

async function readVariant(input: VariantInput, components: readonly WxComponent[], at: string, issues: WxIssues): Promise<WxVariant> {
  const overrides = await inSequence(input.overrides ?? [], async ({ component_id, values }, index) => {
    const where = `${at}.overrides[${index}]`;
    const component = components.find((one) => one.id === component_id);
    if (!component) issues.add(`${where}.component_id`, 'This campaign has no component with this id.');
    return { component_id, values: component ? await readOverride(componentDef(component.type), values, component.values, `${where}.values`, issues) : {} };
  });
  const changing = overrides.filter(({ values }) => Object.keys(values).length > 0);
  return { key: input.key, name: readText(input.name, { max: 40 }, `${at}.name`, issues), weight: input.weight, overrides: changing };
}

/** A test has its control first and gives every visitor exactly one variant. */
async function readVariants(inputs: readonly VariantInput[], components: readonly WxComponent[], issues: WxIssues): Promise<WxVariant[]> {
  if (inputs.length === 0) return [];
  if (inputs.length < 2 || inputs.length > CAMPAIGN_LIMITS.variants) issues.add('variants', `A test has 2 to ${CAMPAIGN_LIMITS.variants} variants.`);
  const variants = await inSequence(inputs, (input, index) => {
    const at = `variants[${index}]`;
    if (input.key !== VARIANT_KEYS[index]) issues.add(`${at}.key`, `This variant is ${VARIANT_KEYS[index] ?? 'one too many'}.`);
    if (!Number.isInteger(input.weight) || input.weight < 1 || input.weight > 100) issues.add(`${at}.weight`, 'A whole number from 1 to 100.');
    if (index === 0 && (input.overrides ?? []).length > 0) issues.add(`${at}.overrides`, 'The first variant is the control: it changes nothing.');
    return readVariant(input, components, at, issues);
  });
  const total = variants.reduce((sum, variant) => sum + variant.weight, 0);
  if (total !== 100) issues.need('variants', `The weights add up to ${total}; they must add up to 100.`);
  return variants;
}

function readUtm(value: string | null | undefined, current: string, name: string, issues: WxIssues): string {
  const tag = value === null || value === undefined ? current : value.trim().toLowerCase();
  if (!tag) return utmFrom(name);
  if (!UTM.test(tag) || tag.length > CAMPAIGN_LIMITS.utm) issues.add('utm_campaign', 'Lower-case letters and numbers joined with - or _, at most 80 characters.');
  return tag;
}

/** The goal needs something to measure. */
function checkGoal(content: CampaignContent, issues: WxIssues): void {
  const hasForm = content.components.some((component) => component.enabled && Array.isArray(component.values.form_fields));
  const hasButton = content.components.some((component) => component.enabled && typeof component.values.cta_url === 'string');
  if (content.goal === 'LEAD' && !hasForm) issues.need('goal', 'A lead is counted when a form is sent: add a Lead form in the Content step, or pick another goal.');
  if (content.goal === 'CTA_CLICK' && !hasButton) issues.need('goal', 'A press is counted only on a button: give a component Button text and a Button link in the Content step, or pick another goal.');
}

function checkDates(content: CampaignContent, issues: WxIssues): void {
  const { starts_at, ends_at } = content;
  if (ends_at && starts_at && ends_at <= starts_at) issues.need('ends_at', 'The end is before the start.');
  if (ends_at && ends_at <= new Date()) issues.need('ends_at', 'The end has passed already.');
  if (!isZone(content.timezone)) issues.add('timezone', 'Not a time zone, such as Asia/Kolkata.');
}

/** The content after a change: `current` with everything `input` sends, checked as a whole. */
export async function readCampaign(input: CampaignInput, current: CampaignContent, issues: WxIssues): Promise<CampaignContent> {
  const sites = [...new Set(input.sites ?? current.sites)];
  // What is kept is checked again: the websites may just have changed under it.
  const components = await readComponents(input.components ?? current.components, sites, issues);
  const name = input.name === null || input.name === undefined ? current.name : readText(input.name, CAMPAIGN_LIMITS.name, 'name', issues);
  const variants = await readVariants(input.variants ?? current.variants, components, issues);
  const content: CampaignContent = {
    name,
    description: input.description === null || input.description === undefined ? current.description : readText(input.description, { max: CAMPAIGN_LIMITS.description }, 'description', issues),
    objective: input.objective ?? current.objective,
    sites,
    components,
    variants,
    winner_variant: variants.some((variant) => variant.key === current.winner_variant) ? current.winner_variant : null,
    starts_at: readMoment(input.starts_at, current.starts_at, 'starts_at', issues),
    ends_at: readMoment(input.ends_at, current.ends_at, 'ends_at', issues),
    timezone: input.timezone ?? current.timezone,
    priority: readPriority(input.priority, current.priority, issues),
    utm_campaign: readUtm(input.utm_campaign, current.utm_campaign, name, issues),
    goal: input.goal ?? current.goal,
  };
  checkDates(content, issues);
  checkGoal(content, issues);
  return content;
}
