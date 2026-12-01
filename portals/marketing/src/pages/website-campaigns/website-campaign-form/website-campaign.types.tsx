import { z } from 'zod';
import type { WebsiteCampaign, WebsiteCampaignGoal, WebsiteCampaignInput, WebsiteCampaignObjective, WebsiteCampaignTemplate, WebsiteCampaignVariantInput } from '@duncit/gql-types';
import { SLUG_KEY_PATTERN } from '@duncit/forms';
import type { Translate } from '@duncit/shell';
import { overrideProblems, wholeNumber, type ComponentRules, type Problem } from '../../website-experience/component-form';
import { addProblems, componentsProblems, FIRST_PRIORITY, isBefore, recordShape, windowProblems } from '../../website-experience/editor/record.types';
import { isFilled, shownFields } from '../../website-experience/registry';
import type { ComponentValues, ExperienceFormValues, FieldValues, Registry } from '../../website-experience/types';
import { campaignComponentsToApi, componentsFromApi, momentToApi, variantValuesFromApi, variantValuesToApi } from '../../website-experience/values';
import { GOALS, OBJECTIVES } from '../copy';

export const VARIANT_KEYS = ['A', 'B', 'C', 'D'] as const;

const UTM_MAX = 80;
const VARIANT_NAME_MAX = 40;
const ALL_VISITORS = 100;

export interface VariantOverride {
  component_id: string;
  values: FieldValues;
}

export interface VariantValues {
  key: string;
  name: string;
  weight: string;
  overrides: VariantOverride[];
}

export interface CampaignFormValues extends ExperienceFormValues {
  objective: WebsiteCampaignObjective;
  goal: WebsiteCampaignGoal;
  utm_campaign: string;
  variants: VariantValues[];
}

export const weightsTotal = (variants: readonly Pick<VariantValues, 'weight'>[]): number => variants.reduce((sum, { weight }) => sum + (Number(weight) || 0), 0);

/** A component of the campaign with its registry entry, by its id. */
const defOf = (components: readonly ComponentValues[], registry: Registry, id: string) => {
  const component = components.find((one) => one.id === id);
  return component && registry.get(component.type);
};

/** What each variant holds otherwise, and that every visitor gets exactly one. */
function variantProblems({ variants, components }: CampaignFormValues, { registry, complete }: ComponentRules, t: Translate): Problem[] {
  const inside = variants.flatMap(({ overrides }, index) =>
    overrides.flatMap(({ component_id, values }, at) => {
      const def = defOf(components, registry, component_id);
      return def ? overrideProblems(def, values, t).map((problem) => ({ ...problem, path: ['variants', index, 'overrides', at, 'values', ...problem.path] })) : [];
    }),
  );
  const total = weightsTotal(variants);
  const uneven = complete && variants.length > 0 && total !== ALL_VISITORS;
  return uneven ? [...inside, { path: ['variants'], message: t('marketing.websiteCampaigns.variant.weightsTotal', { vars: { total: String(total) } }) }] : inside;
}

/** Whether visitors are shown this value of a component. */
function asksFor(component: ComponentValues, registry: Registry, key: string): boolean {
  const def = registry.get(component.type);
  if (!def || !component.enabled || !isFilled(component.values[key])) return false;
  return shownFields(def, component.values).some((field) => field.key === key);
}

/** The goal needs something to measure. */
function goalProblems({ goal, components }: CampaignFormValues, registry: Registry, t: Translate): Problem[] {
  const key = goal === 'LEAD' ? 'form_fields' : 'cta_url';
  if (components.some((component) => asksFor(component, registry, key))) return [];
  return [{ path: ['goal'], message: t(goal === 'LEAD' ? 'marketing.websiteCampaigns.goal.needsForm' : 'marketing.websiteCampaigns.goal.needsButton') }];
}

function dateProblems({ starts_at, ends_at }: CampaignFormValues, t: Translate): Problem[] {
  const passed = ends_at !== '' && isBefore(ends_at, new Date().toISOString());
  if (passed) return [{ path: ['ends_at'], message: t('marketing.websiteExperience.error.endPassed') }];
  return windowProblems(starts_at, ends_at, ['ends_at'], t);
}

/** A campaign, held to the registry. While a draft is kept (`complete` off) it may miss things. */
export const campaignSchema = (t: Translate, rules: ComponentRules) => {
  const tooLong = (max: number) => t('marketing.websiteExperience.error.tooLong', { vars: { max: String(max) } });
  const variant = z.object({
    key: z.string(),
    name: z.string().trim().min(1, t('marketing.websiteExperience.error.required')).max(VARIANT_NAME_MAX, tooLong(VARIANT_NAME_MAX)),
    weight: wholeNumber(t, [1, ALL_VISITORS]),
    overrides: z.array(z.custom<VariantOverride>()),
  });
  return z
    .object({
      ...recordShape(t, rules),
      objective: z.enum(OBJECTIVES),
      goal: z.enum(GOALS),
      utm_campaign: z
        .string()
        .trim()
        .max(UTM_MAX, tooLong(UTM_MAX))
        .refine((value) => value === '' || SLUG_KEY_PATTERN.test(value), t('marketing.websiteCampaigns.form.utmWrong')),
      variants: z.array(variant).max(VARIANT_KEYS.length),
    })
    .superRefine((values, context) => {
      addProblems(context, componentsProblems(values, rules.complete, t));
      addProblems(context, variantProblems(values, rules, t));
      if (!rules.complete) return;
      addProblems(context, goalProblems(values, rules.registry, t));
      addProblems(context, dateProblems(values, t));
    });
};

/** A new campaign, blank or from a template. */
export function newCampaignValues(registry: Registry, timezone: string, template?: WebsiteCampaignTemplate): CampaignFormValues {
  const components = componentsFromApi(template?.components ?? [], registry, () => crypto.randomUUID());
  const asksLead = components.some((component) => asksFor(component, registry, 'form_fields'));
  return {
    name: template?.name ?? '',
    description: template?.description ?? '',
    objective: template?.objective ?? 'OTHER',
    goal: asksLead ? 'LEAD' : 'CTA_CLICK',
    sites: [...(template?.sites ?? [])],
    components,
    variants: [],
    utm_campaign: '',
    starts_at: '',
    ends_at: '',
    timezone,
    priority: FIRST_PRIORITY,
  };
}

export function toCampaignValues(campaign: WebsiteCampaign, registry: Registry): CampaignFormValues {
  return {
    name: campaign.name,
    description: campaign.description,
    objective: campaign.objective,
    goal: campaign.goal,
    sites: [...campaign.sites],
    components: componentsFromApi(campaign.components, registry),
    variants: campaign.variants.map(({ key, name, weight, overrides }) => ({
      key,
      name,
      weight: String(weight),
      overrides: overrides.map(({ component_id, values }) => ({ component_id, values: variantValuesFromApi(values) })),
    })),
    utm_campaign: campaign.utm_campaign,
    starts_at: campaign.starts_at ?? '',
    ends_at: campaign.ends_at ?? '',
    timezone: campaign.timezone,
    priority: String(campaign.priority),
  };
}

function toVariantInput({ key, name, weight, overrides }: VariantValues, components: readonly ComponentValues[], registry: Registry): WebsiteCampaignVariantInput {
  return {
    key,
    name: name.trim(),
    weight: Number(weight),
    // What was written for a component that is gone goes with it.
    overrides: overrides.flatMap(({ component_id, values }) => {
      const def = defOf(components, registry, component_id);
      return def ? [{ component_id, values: variantValuesToApi(def, values) }] : [];
    }),
  };
}

export function toCampaignInput(values: CampaignFormValues, registry: Registry): WebsiteCampaignInput {
  return {
    name: values.name.trim(),
    description: values.description.trim(),
    objective: values.objective,
    goal: values.goal,
    sites: values.sites,
    components: campaignComponentsToApi(values.components, registry, values.sites),
    variants: values.variants.map((variant) => toVariantInput(variant, values.components, registry)),
    // Left out, the server makes one from the name.
    ...(values.utm_campaign.trim() && { utm_campaign: values.utm_campaign.trim() }),
    starts_at: momentToApi(values.starts_at),
    ends_at: momentToApi(values.ends_at),
    timezone: values.timezone,
    priority: Number(values.priority),
  };
}
