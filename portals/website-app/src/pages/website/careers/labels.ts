import type { StatusChipColor } from '@duncit/ui';

/**
 * The server's enums (server careers.schema.ts) and the copy each value reads
 * as. Written out in full: the translation-key gate only sees literal keys.
 */
export const EMPLOYMENT_TYPES = ['FULL_TIME', 'PART_TIME', 'INTERNSHIP', 'CONTRACT', 'FREELANCE', 'TEMPORARY'] as const;
export const WORK_MODES = ['ON_SITE', 'REMOTE', 'HYBRID'] as const;
export const SALARY_PERIODS = ['MONTH', 'YEAR'] as const;

export const EMPLOYMENT_TYPE_KEYS = {
  FULL_TIME: 'websiteApp.careers.type.FULL_TIME',
  PART_TIME: 'websiteApp.careers.type.PART_TIME',
  INTERNSHIP: 'websiteApp.careers.type.INTERNSHIP',
  CONTRACT: 'websiteApp.careers.type.CONTRACT',
  FREELANCE: 'websiteApp.careers.type.FREELANCE',
  TEMPORARY: 'websiteApp.careers.type.TEMPORARY',
} as const;

export const WORK_MODE_KEYS = {
  ON_SITE: 'websiteApp.careers.mode.ON_SITE',
  REMOTE: 'websiteApp.careers.mode.REMOTE',
  HYBRID: 'websiteApp.careers.mode.HYBRID',
} as const;

export const SALARY_PERIOD_KEYS = {
  MONTH: 'websiteApp.careers.period.MONTH',
  YEAR: 'websiteApp.careers.period.YEAR',
} as const;

export const JOB_STATUS_KEYS = {
  DRAFT: 'websiteApp.careers.status.DRAFT',
  OPEN: 'websiteApp.careers.status.OPEN',
  CLOSED: 'websiteApp.careers.status.CLOSED',
  EXPIRED: 'websiteApp.careers.status.EXPIRED',
} as const;

export const JOB_STATUS_COLOR: Record<string, StatusChipColor> = {
  DRAFT: 'default',
  OPEN: 'success',
  CLOSED: 'warning',
  EXPIRED: 'error',
};

type Translate = (key: string) => string;

export const optionsOf = (keys: Readonly<Record<string, string>>, t: Translate) =>
  Object.entries(keys).map(([value, key]) => ({ value, label: t(key) }));
