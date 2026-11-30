import { z } from 'zod';
import type { PricingInclusionFormValues } from '@duncit/utils';

/**
 * The venue-offer pricing switches form — ONE rule set for every surface that
 * edits them: Finance's defaults, a venue's own (its owner, the Venues
 * console) and a host's own (the host, the Hosts console), on the web and in
 * the native app. Each switch is a position (`included`) and whether it
 * follows the level above instead (`follow`); `pricingInclusionInput` in
 * @duncit/utils turns them into what the API takes. Only booleans, so there is
 * nothing a person can type wrong — the schema guards the shape a caller sends.
 */
const choice = z.object({ follow: z.boolean(), included: z.boolean() });

export const pricingInclusionSchema = z.object({
  venue_gst_inclusive: choice,
  venue_commission_inclusive: choice,
});

export type PricingInclusionSchemaValues = z.infer<typeof pricingInclusionSchema> & PricingInclusionFormValues;
