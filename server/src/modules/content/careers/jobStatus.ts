export type JobPostStatus = 'DRAFT' | 'OPEN' | 'CLOSED' | 'EXPIRED';

interface StatusSource {
  is_published: boolean;
  job?: { applications_closed?: boolean; apply_by?: Date | null } | null;
}

/** One rule for where a role stands, used by the portal, the site and apply. */
export function jobStatusOf(doc: StatusSource, now: Date = new Date()): JobPostStatus {
  if (!doc.is_published) return 'DRAFT';
  if (doc.job?.applications_closed) return 'CLOSED';
  const applyBy = doc.job?.apply_by;
  return applyBy && applyBy.getTime() <= now.getTime() ? 'EXPIRED' : 'OPEN';
}

/** `jobStatusOf(...) === 'OPEN'` as a Mongo filter; a role with no job details is open. */
export const openJobsFilter = (now: Date = new Date()) => ({
  'job.applications_closed': { $ne: true },
  $or: [{ 'job.apply_by': null }, { 'job.apply_by': { $gt: now } }],
});
