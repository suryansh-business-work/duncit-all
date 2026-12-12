/** A job's figures as the lines the careers pages print. */
import { interpolate } from '@duncit/i18n';
import { formatCurrency } from '@duncit/utils';
import type { CareersCopy } from './copy';
import type { JobSummary } from './queries';

export const typeLabel = (job: JobSummary, copy: CareersCopy): string => copy.employmentTypes[job.employment_type ?? ''] ?? '';

export const modeLabel = (job: JobSummary, copy: CareersCopy): string => copy.workModes[job.work_mode ?? ''] ?? '';

export function experienceLabel(job: JobSummary, copy: CareersCopy): string {
  const { experience_min: min, experience_max: max } = job;
  if (min != null && max != null) return interpolate(copy.experienceRange, { min, max });
  if (min != null) return interpolate(copy.experienceFrom, { min });
  if (max != null) return interpolate(copy.experienceUpTo, { max });
  return '';
}

function salaryAmount(job: JobSummary, copy: CareersCopy): string {
  const money = (value: number) => formatCurrency(value, job.salary_currency);
  const { salary_min: min, salary_max: max } = job;
  if (min != null && max != null) return interpolate(copy.salaryRange, { min: money(min), max: money(max) });
  if (min != null) return interpolate(copy.salaryFrom, { amount: money(min) });
  if (max != null) return interpolate(copy.salaryUpTo, { amount: money(max) });
  return '';
}

/** '' while the salary is hidden or no figure is given. */
export function salaryLabel(job: JobSummary, copy: CareersCopy): string {
  const amount = job.show_salary ? salaryAmount(job, copy) : '';
  if (!amount) return '';
  return interpolate(job.salary_period === 'YEAR' ? copy.perYear : copy.perMonth, { salary: amount });
}

/** What a job that takes no application says about itself; '' while it is open. */
export function statusLabel(job: JobSummary, copy: CareersCopy): string {
  if (job.status === 'CLOSED') return copy.closed;
  return job.status === 'EXPIRED' ? copy.expired : '';
}
