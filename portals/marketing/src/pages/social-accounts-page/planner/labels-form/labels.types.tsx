import { z } from 'zod';
import type { Translate } from '@duncit/shell';
import { labelsSchema, uniqueTexts } from '../labels';
import type { PlannerPost } from '../planner';

export interface LabelsFormValues {
  add: string[];
  remove: string[];
}

export const BLANK_LABELS: LabelsFormValues = { add: [], remove: [] };

/** Something to do: at least one label to add or to take off. */
export const labelsFormSchema = (t: Translate) =>
  z
    .object({ add: labelsSchema(t), remove: z.array(z.string()) })
    .refine((values) => values.add.length + values.remove.length > 0, { path: ['add'], message: t('marketing.planner.labelsPick') });

/** Every label the posts have, each once: what can be taken off. */
export const labelsOfPosts = (posts: readonly PlannerPost[]): string[] => uniqueTexts(posts.flatMap((post) => post.labels));

export interface LabelsFormProps {
  posts: readonly PlannerPost[];
  /** The labels the team keeps in the calendar's settings. */
  options: readonly string[];
  onCancel: () => void;
  onSubmit: (values: LabelsFormValues) => Promise<unknown>;
}
