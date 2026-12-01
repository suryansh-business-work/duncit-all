import { z } from 'zod';
import { fallbackT, type Translate } from '@duncit/shell';
import { isBefore } from '../../editor/record.types';
import type { ExperienceRecord } from '../../system';
import type { Dates } from '../useLifecycle';

export interface ScheduleFormValues {
  starts_at: string;
  ends_at: string;
  /** Not asked: the clock both are picked on. */
  timezone: string;
}

/** An occasion always ends; a campaign may run until it is paused. */
export const scheduleSchema = (endRequired: boolean, t: Translate = fallbackT) =>
  z
    .object({ starts_at: z.string().min(1, t('marketing.websiteExperience.error.required')), ends_at: z.string(), timezone: z.string() })
    .refine(({ starts_at }) => !starts_at || isBefore(new Date().toISOString(), starts_at), { path: ['starts_at'], message: t('marketing.websiteExperience.error.startPassed') })
    .refine(({ ends_at }) => !endRequired || ends_at !== '', { path: ['ends_at'], message: t('marketing.websiteExperience.error.required') })
    .refine(({ starts_at, ends_at }) => !starts_at || !ends_at || isBefore(starts_at, ends_at), { path: ['ends_at'], message: t('marketing.websiteExperience.error.endFirst') });

export const toScheduleValues = ({ starts_at, ends_at, timezone }: Pick<ExperienceRecord, 'starts_at' | 'ends_at' | 'timezone'>): ScheduleFormValues => ({ starts_at: starts_at ?? '', ends_at: ends_at ?? '', timezone });

export const toDates = ({ starts_at, ends_at }: ScheduleFormValues): Dates => ({ starts_at, ends_at: ends_at || null });

export interface ScheduleFormProps {
  record: ExperienceRecord;
  endRequired: boolean;
  busy: boolean;
  onSubmit: (dates: Dates) => void;
  onCancel: () => void;
}
