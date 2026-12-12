/** One job's page at /careers/<slug>: what it is, the facts, how to apply, and the other openings. */
import { escapeHtml, safeUrl } from '../../scripts/content-format';
import type { CareersCopy } from './copy';
import { careerPath, CAREERS_PAGE } from './path';
import { applyButton, CARD, hrContact, jobFacts, notice, SECONDARY_BUTTON } from './parts';
import type { HrContact, JobDetail, JobSummary } from './queries';

const HEADING = 'mt-8 font-head text-2xl font-extrabold tracking-tight text-ink';

/** A blank line starts a new paragraph; a single break stays a break. */
export const paragraphs = (text: string): string =>
  text
    .split(/\n\s*\n/)
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => `<p class="mt-3 leading-relaxed whitespace-pre-line">${escapeHtml(part)}</p>`)
    .join('');

const listSection = (title: string, items: string[]): string =>
  items.length
    ? `<h2 class="${HEADING}">${escapeHtml(title)}</h2>
       <ul class="mt-3 space-y-2 pl-5 leading-relaxed">${items.map((item) => `<li class="list-disc">${escapeHtml(item)}</li>`).join('')}</ul>`
    : '';

function banner(job: JobDetail, copy: CareersCopy): string {
  if (job.status === 'CLOSED') return `<div class="mb-6" role="status">${notice(copy.closedBanner, 'fa-circle-xmark')}</div>`;
  return job.status === 'EXPIRED' ? `<div class="mb-6" role="status">${notice(copy.expiredBanner, 'fa-hourglass-end')}</div>` : '';
}

const factList = (job: JobDetail, copy: CareersCopy): string => {
  const facts = [...jobFacts(job, copy), { icon: 'fa-graduation-cap', label: copy.education, value: job.education }].filter((fact) => fact.value);
  return `<dl class="grid gap-3">${facts
    .map(
      (fact) => `<div class="flex items-start gap-3">
        <i class="fa-solid ${fact.icon} mt-1 w-5 text-center text-primary-ink" aria-hidden="true"></i>
        <div><dt class="text-xs font-bold tracking-wide text-ink-soft uppercase">${escapeHtml(fact.label)}</dt><dd class="font-semibold text-ink">${escapeHtml(fact.value)}</dd></div>
      </div>`
    )
    .join('')}</dl>`;
};

const otherRoles = (job: JobDetail, others: JobSummary[], copy: CareersCopy): string => {
  const open = others.filter((other) => other.id !== job.id && other.status === 'OPEN').slice(0, 4);
  if (!open.length) return '';
  return `<section class="mt-12">
    <h2 class="font-head text-2xl font-extrabold tracking-tight text-ink">${escapeHtml(copy.otherRoles)}</h2>
    <ul class="mt-4 grid gap-4 sm:grid-cols-2">${open
      .map(
        (other) => `<li class="list-none"><a class="${CARD} block p-5 transition duration-300 ease-soft hover:-translate-y-0.5" href="${careerPath(other.slug)}">
          <span class="block font-head font-extrabold text-ink">${escapeHtml(other.title)}</span>
          <span class="mt-1 block text-sm font-semibold text-ink-soft">${escapeHtml([other.department, other.location].filter(Boolean).join(' · '))}</span>
        </a></li>`
      )
      .join('')}</ul>
  </section>`;
};

export interface JobPageData {
  job: JobDetail;
  others: JobSummary[];
  /** Careers Settings' contact, whose name the job itself does not carry. */
  hr: HrContact;
}

export function renderJobDetail({ job, others, hr }: JobPageData, copy: CareersCopy): string {
  const contact = hrContact({ hr_name: job.hr_name || hr.hr_name, hr_email: job.hr_email, hr_phone: job.hr_phone }, copy);
  const image = job.image_url ? `<img src="${safeUrl(job.image_url)}" alt="" class="mb-6 w-full rounded-card object-cover" />` : '';
  return `<div data-careers-rendered data-job-id="${escapeHtml(job.id)}">
    <nav aria-label="${escapeHtml(copy.allRoles)}" class="mb-6">
      <a class="inline-flex items-center gap-2 font-head text-sm font-bold text-primary-ink hover:underline" href="${CAREERS_PAGE}">
        <i class="fa-solid fa-arrow-left" aria-hidden="true"></i>${escapeHtml(copy.allRoles)}
      </a>
    </nav>
    ${banner(job, copy)}
    <div class="grid items-start gap-10 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div class="min-w-0">
        ${image}
        ${job.summary ? `<p class="text-lg leading-relaxed font-semibold text-ink">${escapeHtml(job.summary)}</p>` : ''}
        ${job.description ? `<h2 class="${HEADING}">${escapeHtml(copy.about)}</h2>${paragraphs(job.description)}` : ''}
        ${listSection(copy.responsibilities, job.responsibilities)}
        ${listSection(copy.requirements, job.requirements)}
        ${listSection(copy.niceToHave, job.nice_to_have)}
        ${listSection(copy.skills, job.skills)}
        ${listSection(copy.benefits, job.benefits)}
      </div>
      <aside class="${CARD} grid gap-5 p-6 lg:sticky lg:top-28">
        ${factList(job, copy)}
        <div class="grid gap-3">
          ${applyButton(job, copy)}
          <button type="button" data-job-share class="${SECONDARY_BUTTON}"><i class="fa-solid fa-share-nodes" aria-hidden="true"></i><span>${escapeHtml(copy.share)}</span></button>
          <p data-job-share-status class="sr-only" role="status"></p>
        </div>
        ${contact}
      </aside>
    </div>
    ${otherRoles(job, others, copy)}
  </div>`;
}
