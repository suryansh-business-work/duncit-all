/**
 * The markup the listing and the job page share. Every author string is
 * escaped; the server and the browser fallback draw with the same functions.
 */
import { interpolate } from '@duncit/i18n';
import { escapeHtml } from '../../scripts/content-format';
import type { CareersCopy } from './copy';
import { experienceLabel, modeLabel, salaryLabel, typeLabel } from './format';
import type { HrContact, JobSummary } from './queries';

export const CARD = 'rounded-card border border-line bg-surface shadow-soft';

export const PRIMARY_BUTTON =
  'inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-primary-dark px-6 font-head text-sm font-bold text-white shadow-soft transition duration-300 ease-soft hover:-translate-y-0.5 hover:shadow-lift';

export const SECONDARY_BUTTON =
  'inline-flex min-h-12 items-center justify-center gap-2 rounded-full border border-line bg-surface px-6 font-head text-sm font-bold text-ink transition duration-300 ease-soft hover:-translate-y-0.5';

export const BADGE = 'inline-flex items-center rounded-full bg-tertiary px-3 py-1 font-head text-xs font-extrabold tracking-wide text-on-accent uppercase';

export interface Fact {
  icon: string;
  label: string;
  value: string;
  /** A bare number or date says nothing beside an icon, so its label is printed too. */
  named?: boolean;
}

/** The facts of a job that have something to say, in reading order. */
export function jobFacts(job: JobSummary, copy: CareersCopy): Fact[] {
  const facts: Fact[] = [
    { icon: 'fa-building', label: copy.department, value: job.department },
    { icon: 'fa-location-dot', label: copy.location, value: job.location },
    { icon: 'fa-house-laptop', label: copy.workMode, value: modeLabel(job, copy) },
    { icon: 'fa-clock', label: copy.employmentType, value: typeLabel(job, copy) },
    { icon: 'fa-chart-line', label: copy.experience, value: experienceLabel(job, copy) },
    { icon: 'fa-wallet', label: copy.salary, value: salaryLabel(job, copy) },
    { icon: 'fa-user-plus', label: copy.openings, value: job.openings ? String(job.openings) : '', named: true },
    // Nobody yet is not worth telling an applicant.
    { icon: 'fa-users', label: copy.applicants, value: job.applicant_count ? String(job.applicant_count) : '', named: true },
    { icon: 'fa-calendar', label: copy.posted, value: job.posted_label, named: true },
    { icon: 'fa-hourglass-half', label: copy.applyBy, value: job.apply_by_label, named: true },
  ];
  return facts.filter((fact) => fact.value);
}

export const notice = (text: string, icon: string): string => `
  <div class="${CARD} flex items-center gap-4 p-6 text-ink-soft">
    <span class="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-lilac text-secondary" aria-hidden="true"><i class="fa-solid ${icon}"></i></span>
    <p>${escapeHtml(text)}</p>
  </div>`;

/** Opens the shared CareersApply dialog for this job, with what it must ask for. */
export const applyButton = (job: JobSummary, copy: CareersCopy): string =>
  job.status === 'OPEN'
    ? `<button type="button" data-apply-role data-role-id="${escapeHtml(job.id)}" data-role-title="${escapeHtml(job.title)}" data-require-phone="${job.require_phone}" data-require-resume="${job.require_resume}" aria-haspopup="dialog" aria-label="${escapeHtml(`${copy.apply}: ${job.title}`)}" class="${PRIMARY_BUTTON}">
        <i class="fa-solid fa-paper-plane" aria-hidden="true"></i> ${escapeHtml(copy.apply)}
      </button>`
    : '';

/** Who to write to; nothing until an HR email or phone is saved. */
export function hrContact(hr: HrContact, copy: CareersCopy): string {
  const email = hr.hr_email
    ? `<a class="font-bold text-primary-ink underline" href="mailto:${escapeHtml(hr.hr_email)}">${escapeHtml(hr.hr_email)}</a>`
    : '';
  const phone = hr.hr_phone
    ? `<a class="font-bold text-primary-ink underline" href="tel:${escapeHtml(hr.hr_phone)}">${escapeHtml(hr.hr_phone)}</a>`
    : '';
  if (!email && !phone) return '';
  const lines = [hr.hr_name ? escapeHtml(hr.hr_name) : '', email, phone].filter(Boolean);
  return `<div data-hr-contact>
    <h2 class="font-head text-base font-extrabold text-ink">${escapeHtml(copy.hrHeading)}</h2>
    <p class="mt-2 grid gap-1 break-words">${lines.map((line) => `<span>${line}</span>`).join('')}</p>
  </div>`;
}

export const openRolesLine = (copy: CareersCopy, count: number): string => interpolate(copy.openRoles, { total: count });
