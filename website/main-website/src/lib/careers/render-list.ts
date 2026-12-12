/** The listing on /careers: filters, one card per job, and who to write to. */
import { escapeHtml } from '../../scripts/content-format';
import type { CareersCopy } from './copy';
import { modeLabel, statusLabel, typeLabel } from './format';
import { careerPath } from './path';
import { applyButton, BADGE, CARD, hrContact, jobFacts, notice, openRolesLine, SECONDARY_BUTTON } from './parts';
import type { HrContact, JobSummary } from './queries';

const FIELD = 'min-h-11 w-full rounded-xl border border-line bg-surface px-3 text-sm font-semibold text-ink';

/** The dimensions a visitor can narrow by; each is also a `data-*` on the card. */
const FILTERS = [
  { key: 'department', label: (copy: CareersCopy) => copy.department, value: (job: JobSummary) => job.department },
  { key: 'location', label: (copy: CareersCopy) => copy.location, value: (job: JobSummary) => job.location },
  { key: 'mode', label: (copy: CareersCopy) => copy.workMode, value: (job: JobSummary, copy: CareersCopy) => modeLabel(job, copy) },
  { key: 'type', label: (copy: CareersCopy) => copy.employmentType, value: (job: JobSummary, copy: CareersCopy) => typeLabel(job, copy) },
] as const;

/** A drop-down only when it would narrow something: two or more distinct values. */
function filterSelect(filter: (typeof FILTERS)[number], jobs: JobSummary[], copy: CareersCopy): string {
  const values = [...new Set(jobs.map((job) => filter.value(job, copy)).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  if (values.length < 2) return '';
  const options = values.map((value) => `<option value="${escapeHtml(value)}">${escapeHtml(value)}</option>`).join('');
  return `<label class="grid gap-1 text-xs font-bold text-ink-soft">${escapeHtml(filter.label(copy))}
    <select name="${filter.key}" class="${FIELD}"><option value="">${escapeHtml(copy.any)}</option>${options}</select>
  </label>`;
}

const filterBar = (jobs: JobSummary[], copy: CareersCopy): string => `
  <form data-careers-filters role="search" class="${CARD} mb-5 grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-5">
    <label class="grid gap-1 text-xs font-bold text-ink-soft">${escapeHtml(copy.search)}
      <input type="search" name="q" autocomplete="off" class="${FIELD}" />
    </label>
    ${FILTERS.map((filter) => filterSelect(filter, jobs, copy)).join('')}
  </form>`;

function jobCard(job: JobSummary, copy: CareersCopy): string {
  const status = statusLabel(job, copy);
  const facts = jobFacts(job, copy)
    .filter((fact) => fact.label !== copy.department)
    .map(
      (fact) =>
        `<li class="inline-flex items-center gap-1.5"><i class="fa-solid ${fact.icon}" aria-hidden="true"></i><span class="${fact.named ? 'font-bold' : 'sr-only'}">${escapeHtml(fact.label)}: </span>${escapeHtml(fact.value)}</li>`
    )
    .join('');
  const search = [job.title, job.department, job.location, job.summary].join(' ').toLowerCase();
  return `
    <li class="list-none" data-job data-department="${escapeHtml(job.department)}" data-location="${escapeHtml(job.location)}" data-mode="${escapeHtml(modeLabel(job, copy))}" data-type="${escapeHtml(typeLabel(job, copy))}" data-search="${escapeHtml(search)}">
      <div class="${CARD} flex h-full flex-col gap-4 p-6 sm:p-8">
        <div class="flex items-start gap-4">
          <span class="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-primary-light text-lg text-primary-ink" aria-hidden="true"><i class="fa-solid fa-briefcase"></i></span>
          <div class="min-w-0">
            <h3 class="font-head text-xl leading-snug font-extrabold tracking-tight text-ink"><a class="hover:underline" href="${careerPath(job.slug)}">${escapeHtml(job.title)}</a></h3>
            ${job.department ? `<p class="mt-1 text-sm font-bold text-ink-soft">${escapeHtml(job.department)}</p>` : ''}
          </div>
          ${status ? `<span class="${BADGE} ml-auto">${escapeHtml(status)}</span>` : ''}
        </div>
        ${facts ? `<ul class="flex flex-wrap gap-x-4 gap-y-2 text-sm font-semibold text-ink-soft">${facts}</ul>` : ''}
        ${job.summary ? `<p class="text-[0.95rem] leading-relaxed text-ink-soft">${escapeHtml(job.summary)}</p>` : ''}
        <div class="mt-auto flex flex-wrap gap-3">
          <a class="${SECONDARY_BUTTON}" href="${careerPath(job.slug)}" aria-label="${escapeHtml(`${copy.viewDetails}: ${job.title}`)}">${escapeHtml(copy.viewDetails)}</a>
          ${applyButton(job, copy)}
        </div>
      </div>
    </li>`;
}

export function renderJobList(jobs: JobSummary[], hr: HrContact, copy: CareersCopy): string {
  const contact = hrContact(hr, copy);
  const footer = contact ? `<div class="${CARD} mt-6 p-6 text-ink-soft">${contact}</div>` : '';
  if (!jobs.length) return `<div data-careers-rendered>${notice(copy.noRoles, 'fa-hourglass-half')}${footer}</div>`;
  const openCount = jobs.filter((job) => job.status === 'OPEN').length;
  return `<div data-careers-rendered>
    ${jobs.length > 1 ? filterBar(jobs, copy) : ''}
    <p class="mb-4 text-sm font-bold text-ink-soft">${escapeHtml(openRolesLine(copy, openCount))}</p>
    <ul class="grid gap-5 lg:grid-cols-2">${jobs.map((job) => jobCard(job, copy)).join('')}</ul>
    <div data-careers-nomatch hidden aria-live="polite">${notice(copy.noMatches, 'fa-magnifying-glass')}</div>
    ${footer}
  </div>`;
}
