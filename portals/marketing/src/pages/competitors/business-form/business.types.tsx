import { z } from 'zod';
import { fallbackT, type Translate } from '@duncit/shell';
import { LIMITS } from '../limits';
import type { Business, WeightRow } from '../types';

export interface BusinessFormValues {
  name: string;
  description: string;
  keywords: string[];
  cities: string[];
  is_active: boolean;
}

export const businessSchema = (t: Translate = fallbackT) => {
  const atMost = (max: number) => t('marketing.competitors.form.tooLong', { vars: { max: String(max) } });
  const list = (max: number, items: number) => z.array(z.string().max(max, atMost(max))).max(items, t('marketing.competitors.form.tooManyEntries', { vars: { max: String(items) } }));
  return z.object({
    name: z.string().trim().min(LIMITS.name.min, t('marketing.competitors.form.nameShort')).max(LIMITS.name.max, atMost(LIMITS.name.max)),
    description: z.string().trim().max(LIMITS.description, atMost(LIMITS.description)),
    keywords: list(LIMITS.keyword, LIMITS.keywords),
    cities: list(LIMITS.city, LIMITS.cities),
    is_active: z.boolean(),
  });
};

export const toBusinessValues = (business: Business | null): BusinessFormValues => ({
  name: business?.name ?? '',
  description: business?.description ?? '',
  keywords: [...(business?.keywords ?? [])],
  cities: [...(business?.cities ?? [])],
  is_active: business?.is_active ?? true,
});

/** The weights are edited beside the form, so a save of one never loses the other. */
export const toBusinessInput = (values: BusinessFormValues, weights: readonly WeightRow[] | null) => ({ ...values, weights: weights ? weights.map(({ key, weight }) => ({ key, weight })) : null });

export interface BusinessFormProps {
  /** Null to add one. */
  business: Business | null;
  readOnly: boolean;
  busy: boolean;
  onSubmit: (values: BusinessFormValues) => Promise<boolean>;
  onCancel?: () => void;
}
