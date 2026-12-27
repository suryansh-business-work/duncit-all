/**
 * CMS widget `grievance-track`: where a grievance stands, by its number and the
 * email it was raised with. No login: whoever complains may have left Duncit.
 *
 * Root: the `<form>` itself, with
 *   - `data-graphql-url` — where to POST `trackGrievance`;
 *   - `data-copy` — JSON of `GrievanceTrackCopy`, `{placeholders}` unresolved;
 *   - fields `grievance_no` and `email`, one submit button and an error line
 *     marked `[data-form-error]`;
 *   - `[data-track-result]` (starts `hidden`) holding `[data-track="status"]`,
 *     `[data-track="subject"]`, `[data-track="raised"]` and `[data-track="answer"]`.
 */
import { TRACK_GRIEVANCE_SDL, isGrievanceOpen, type GrievanceStatus, type TrackedGrievance } from '@duncit/utils';
import { claimRoot, detach, formText, postGraphql, readJson, showError } from './dom';

export interface GrievanceTrackCopy {
  /** `{number} · raised on {date}` */
  raisedOn: string;
  /** `You will have an answer by {date}.` */
  decideBy: string;
  notFound: string;
  failed: string;
  statuses: Record<GrievanceStatus, string>;
}

/** "Oct 19, 2026", as the rest of the site writes a date. */
const formatDay = (value: string): string =>
  new Intl.DateTimeFormat('en', { month: 'short', day: '2-digit', year: 'numeric' }).format(new Date(value));

function show(panel: HTMLElement, copy: GrievanceTrackCopy, found: TrackedGrievance): void {
  const words: Record<string, string> = {
    status: copy.statuses[found.status],
    subject: found.subject,
    raised: copy.raisedOn.replace('{number}', () => found.grievance_no).replace('{date}', () => formatDay(found.created_at)),
    answer: isGrievanceOpen(found.status)
      ? copy.decideBy.replace('{date}', () => formatDay(found.redress_due_at))
      : found.resolution,
  };
  for (const slot of panel.querySelectorAll<HTMLElement>('[data-track]')) {
    slot.textContent = words[String(slot.dataset.track)] ?? '';
  }
  panel.classList.remove('hidden');
}

async function track(form: HTMLFormElement, panel: HTMLElement, copy: GrievanceTrackCopy): Promise<void> {
  const errBox = form.querySelector<HTMLElement>('[data-form-error]');
  const button = form.querySelector('button');
  const data = new FormData(form);
  showError(errBox, null);
  panel.classList.add('hidden');
  if (button) button.disabled = true;
  try {
    const { data: answer, errors } = await postGraphql<{ trackGrievance: TrackedGrievance | null }>(
      form.dataset.graphqlUrl ?? '',
      TRACK_GRIEVANCE_SDL,
      { grievance_no: formText(data, 'grievance_no'), email: formText(data, 'email') },
    );
    if (errors?.length) showError(errBox, errors[0].message);
    else if (answer?.trackGrievance) show(panel, copy, answer.trackGrievance);
    else showError(errBox, copy.notFound);
  } catch (error) {
    console.error('grievance tracking failed', { error });
    showError(errBox, copy.failed);
  } finally {
    if (button) button.disabled = false;
  }
}

export function mount(root: HTMLElement): void {
  const panel = root.querySelector<HTMLElement>('[data-track-result]');
  if (!(root instanceof HTMLFormElement) || !panel || !claimRoot(root)) return;
  const copy = readJson<GrievanceTrackCopy>(root.dataset.copy);
  root.addEventListener('submit', (event) => {
    event.preventDefault();
    detach(track(root, panel, copy), 'grievance-track');
  });
}
