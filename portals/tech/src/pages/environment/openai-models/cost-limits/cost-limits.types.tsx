import { z } from 'zod';
import type { useTranslation } from '@duncit/app-settings';
import type { CatalogView } from '../queries';

type Translate = ReturnType<typeof useTranslation>['t'];

/** The same bounds the server enforces in openaiModels.service. */
export const LIMIT_BOUNDS = {
  price: { min: 0.01, max: 10_000 },
  days: { min: 1, max: 365 },
} as const;

export const makeCostLimitsSchema = (t: Translate) => {
  const number = t('tech.openAiModels.limits.number');
  const range = (bounds: { min: number; max: number }) => t('tech.openAiModels.limits.range', { vars: bounds });
  const price = z.coerce.number({ message: number }).min(LIMIT_BOUNDS.price.min, range(LIMIT_BOUNDS.price)).max(LIMIT_BOUNDS.price.max, range(LIMIT_BOUNDS.price));
  return z.object({
    high_input_per_1m: price,
    high_output_per_1m: price,
    shutdown_warn_days: z.coerce
      .number({ message: number })
      .int(t('tech.openAiModels.limits.whole'))
      .min(LIMIT_BOUNDS.days.min, range(LIMIT_BOUNDS.days))
      .max(LIMIT_BOUNDS.days.max, range(LIMIT_BOUNDS.days)),
  });
};

export type CostLimitsValues = z.infer<ReturnType<typeof makeCostLimitsSchema>>;

export const toCostLimits = (catalog: Pick<CatalogView, keyof CostLimitsValues>): CostLimitsValues => ({
  high_input_per_1m: catalog.high_input_per_1m,
  high_output_per_1m: catalog.high_output_per_1m,
  shutdown_warn_days: catalog.shutdown_warn_days,
});
