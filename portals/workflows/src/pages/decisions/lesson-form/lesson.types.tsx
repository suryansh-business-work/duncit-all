import { z } from 'zod';
import type { Translate } from '@duncit/shell';
import type { Lesson } from '../../../lib/types';

/** The server's own bounds (lessons.service). */
export const LESSON_LIMITS = { min: 5, max: 1000 } as const;

export const buildLessonSchema = (t: Translate) =>
  z.object({
    text: z
      .string()
      .trim()
      .min(LESSON_LIMITS.min, t('workflows.decisions.lessonShort'))
      .max(LESSON_LIMITS.max, t('workflows.decisions.tooLong', { vars: { max: LESSON_LIMITS.max } })),
    workflow_id: z.string(),
    active: z.boolean(),
  });

export type LessonValues = z.infer<ReturnType<typeof buildLessonSchema>>;

export const lessonValues = (lesson: Lesson | null): LessonValues => ({ text: lesson?.text ?? '', workflow_id: lesson?.workflow_id ?? '', active: lesson?.active ?? true });

/** A lesson of one step stays with it, until it is moved to another workflow. */
export const lessonInput = (values: LessonValues, lesson: Lesson | null) => ({
  text: values.text,
  active: values.active,
  workflow_id: values.workflow_id || null,
  node_id: lesson && lesson.workflow_id === values.workflow_id ? lesson.node_id || null : null,
});

export interface LessonFormProps {
  formId: string;
  lesson: Lesson | null;
  workflows: readonly { id: string; name: string }[];
  onSubmit: (values: LessonValues) => Promise<void>;
}
