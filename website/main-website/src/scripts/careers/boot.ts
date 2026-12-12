/**
 * The careers pages' runtime. The site server normally sends the jobs already
 * drawn; when it could not ask the API (or under `astro dev`, which has no
 * server) they are loaded and drawn here with the same functions. Either way
 * the filters, the share button and the visit count are wired up after.
 */
import type { CareersCopy } from '../../lib/careers/copy';
import { notice } from '../../lib/careers/parts';
import { careerSlugFromPath, CAREERS_PAGE } from '../../lib/careers/path';
import { JOB_DETAIL_QUERY, JOB_LIST_QUERY } from '../../lib/careers/queries';
import { renderJobDetail } from '../../lib/careers/render-detail';
import { renderJobList } from '../../lib/careers/render-list';
import type { JobDetailData, JobListData } from '../../lib/careers/queries';
import { askCareers } from './api';
import { wireFilters } from './filters';
import { recordView, wireShare } from './job-page';

async function drawList(root: HTMLElement, url: string, copy: CareersCopy): Promise<void> {
  const data = await askCareers<JobListData>(url, JOB_LIST_QUERY);
  root.innerHTML = renderJobList(data.publicJobPosts, data.publicCareerSettings, copy);
}

async function drawJob(root: HTMLElement, url: string, copy: CareersCopy): Promise<void> {
  const slug = careerSlugFromPath(location.pathname);
  const data = slug ? await askCareers<JobDetailData>(url, JOB_DETAIL_QUERY, { slug }) : null;
  const job = data?.publicJobPost;
  if (!data || !job) {
    location.replace(CAREERS_PAGE);
    return;
  }
  root.innerHTML = renderJobDetail({ job, others: data.publicJobPosts, hr: data.publicCareerSettings }, copy);
  const heading = document.querySelector('[data-page-heading]');
  if (heading) heading.textContent = job.title;
  document.title = `${job.title} — ${copy.metaSuffix}`;
}

export async function bootCareers(root: HTMLElement, copy: CareersCopy): Promise<void> {
  const url = root.dataset.graphqlUrl ?? '';
  const detail = root.dataset.mode === 'detail';
  if (!root.querySelector('[data-careers-rendered]')) {
    try {
      await (detail ? drawJob(root, url, copy) : drawList(root, url, copy));
    } catch (error) {
      // The visitor gets the friendly line; the developer gets the reason.
      console.error('careers page failed to load', error);
      root.innerHTML = notice(copy.loadError, 'fa-cloud-bolt');
      return;
    }
  }
  if (!detail) {
    wireFilters(root);
    return;
  }
  wireShare(root, copy);
  await recordView(url, root);
}
