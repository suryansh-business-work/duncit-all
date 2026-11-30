import { z } from 'zod';
import type { Translate } from '@duncit/shell';
import { checkPeriod, periodShape, type PeriodValues } from '../period';

export const chatReviewSchema = (t: Translate) => z.object(periodShape).superRefine((values, ctx) => checkPeriod(values, ctx, t));

export interface ChatReviewFormProps {
  busy: boolean;
  onSubmit: (values: PeriodValues) => Promise<void>;
}
