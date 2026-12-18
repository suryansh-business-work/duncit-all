import type { StrategicWeightsInput } from '@duncit/gql-types';

export const WEIGHT_FIELDS = ['category', 'proximity', 'events', 'pricing', 'capacity', 'contact'] as const;
export type WeightField = (typeof WEIGHT_FIELDS)[number];

/** Kept as typed: an empty box is a mistake to point out, not a weight of 0. */
export type WeightsFormValues = Record<WeightField, string>;

const mapFields = <T, U>(source: Record<WeightField, T>, read: (value: T) => U) => Object.fromEntries(WEIGHT_FIELDS.map((field) => [field, read(source[field])])) as Record<WeightField, U>;

export const toWeightsForm = (weights: StrategicWeightsInput): WeightsFormValues => mapFields(weights, String);
export const toWeightsInput = (values: WeightsFormValues): StrategicWeightsInput => mapFields(values, Number);

/** What the boxes add up to, to two decimals so 33.3 + 33.3 + 33.4 is 100. */
export const weightsTotal = (values: WeightsFormValues): number => Math.round(WEIGHT_FIELDS.reduce((sum, field) => sum + Number(values[field]), 0) * 100) / 100;
