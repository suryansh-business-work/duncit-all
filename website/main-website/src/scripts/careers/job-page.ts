/** What a job's page does in the browser: share its link, and count the visit. */
import type { CareersCopy } from '../../lib/careers/copy';
import { RECORD_JOB_VIEW } from '../../lib/careers/queries';
import { askCareers } from './api';

export function wireShare(root: HTMLElement, copy: CareersCopy): void {
  const button = root.querySelector<HTMLButtonElement>('[data-job-share]');
  if (!button) return;
  const announce = (text: string) => {
    const label = button.querySelector('span');
    const status = root.querySelector('[data-job-share-status]');
    if (label) label.textContent = text;
    if (status) status.textContent = text;
  };
  const share = async () => {
    try {
      if (navigator.share) {
        await navigator.share({ title: document.title, url: location.href });
        return;
      }
      await navigator.clipboard.writeText(location.href);
      announce(copy.linkCopied);
    } catch (error) {
      // Closing the share sheet is a choice, not a failure.
      if ((error as Error).name === 'AbortError') return;
      console.error('job share failed', error);
      announce(copy.shareFailed);
    }
  };
  button.addEventListener('click', () => {
    share().catch((error: unknown) => console.error('job share crashed', error));
  });
}

/** True the first time this browser session opens the job. */
function firstVisit(jobId: string): boolean {
  const key = `duncit.job-view.${jobId}`;
  try {
    const seen = sessionStorage.getItem(key);
    sessionStorage.setItem(key, '1');
    return !seen;
  } catch (error) {
    // Storage is blocked: the visit still counts, but never as a new visitor.
    console.warn('job view storage unavailable', error);
    return false;
  }
}

export async function recordView(graphqlUrl: string, root: HTMLElement): Promise<void> {
  const jobId = root.querySelector<HTMLElement>('[data-job-id]')?.dataset.jobId;
  if (!jobId) return;
  try {
    await askCareers(graphqlUrl, RECORD_JOB_VIEW, { job_id: jobId, first_view: firstVisit(jobId) });
  } catch (error) {
    // A visit that could not be counted changes nothing the visitor sees.
    console.warn('job view not counted', error);
  }
}
