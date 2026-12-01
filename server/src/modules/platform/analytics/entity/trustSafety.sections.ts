import { DELETION_REQUEST_STATUSES } from '@modules/access/accountDeletion/accountDeletion.model';
import { HEALTH_APPEAL_STATUSES } from '@modules/access/accountHealth/healthAppeal.model';
import { consoleLink } from './links';
import { userNames } from './lookups';
import type { AnalyticsWindow } from './window';
import { breakdown, countMap, fixedSlices, type AnalyticsBreakdown, type AnalyticsLeaderboard } from './shapes';
import {
  loadAppealStatus,
  loadDeductionSubjects,
  loadDeletionMix,
  loadDeletionQueue,
  loadVerificationStatus,
  type Reviewer,
} from './trustSafety.data';

/** The Trust and Safety page's splits and its ranking of reviewers. */

export const DELETIONS = consoleLink('tech', '/account-deletions');
export const APPEALS = consoleLink('legal', '/account-health-appeals');
export const BLOCKS = consoleLink('legal', '/ugc-monitoring?tab=blocked');
export const USERS = consoleLink('admin', '/users');

const QUEUE_KEYS = ['OVERDUE', 'THIS_WEEK', 'LATER'] as const;
const REASON_KEYS = ['GIVEN', 'NOT_GIVEN'] as const;
const SUBJECT_KEYS = ['USER', 'VENUE'] as const;
const VERIFICATION_KEYS = ['PENDING', 'APPROVED', 'REJECTED'] as const;

/** Everything the page splits, as it stands or over the period. */
export async function loadMixes(window: AnalyticsWindow) {
  const [deletions, queue, subjects, appeals, verifications] = await Promise.all([
    loadDeletionMix(window.from, window.to),
    loadDeletionQueue(new Date()),
    loadDeductionSubjects(window.from, window.to),
    loadAppealStatus(window.from, window.to),
    loadVerificationStatus(),
  ]);
  return { deletions, queue, subjects, appeals, verifications };
}

type Mixes = Awaited<ReturnType<typeof loadMixes>>;

export function safetyBreakdowns(mix: Mixes): AnalyticsBreakdown[] {
  const ordered = { ordered: true } as const;
  const allTime = { scope: 'ALL_TIME', ordered: true } as const;
  return [
    breakdown('tns_deletion_status', fixedSlices(DELETION_REQUEST_STATUSES, countMap(mix.deletions.status)), {
      ...ordered,
      link: DELETIONS,
    }),
    breakdown('tns_deletion_reason', fixedSlices(REASON_KEYS, countMap(mix.deletions.reason)), { link: DELETIONS }),
    breakdown('tns_deletion_queue', fixedSlices(QUEUE_KEYS, countMap(mix.queue)), { ...allTime, link: DELETIONS }),
    breakdown('tns_deduction_subject', fixedSlices(SUBJECT_KEYS, countMap(mix.subjects)), { link: USERS }),
    breakdown('tns_appeal_status', fixedSlices(HEALTH_APPEAL_STATUSES, countMap(mix.appeals)), {
      ...ordered,
      link: APPEALS,
    }),
    breakdown('tns_verification_status', fixedSlices(VERIFICATION_KEYS, countMap(mix.verifications)), {
      ...allTime,
      link: USERS,
    }),
  ];
}

const decisionsOf = (row: Reviewer) => row.deletions + row.appeals + row.verifications;

/** The ten staff members who decided the most in the period. */
export async function reviewerLeaderboard(reviewers: readonly Reviewer[]): Promise<AnalyticsLeaderboard> {
  const ranked = [...reviewers]
    .sort((a, b) => decisionsOf(b) - decisionsOf(a) || a.id.localeCompare(b.id))
    .slice(0, 10);
  const names = await userNames(ranked.map((row) => row.id));
  return {
    key: 'tns_reviewers',
    columns: [
      { key: 'tns_decisions', format: 'COUNT' },
      { key: 'tns_deletions', format: 'COUNT' },
      { key: 'tns_appeals', format: 'COUNT' },
      { key: 'tns_verifications', format: 'COUNT' },
    ],
    link: USERS,
    rows: ranked.map((row) => ({
      id: row.id,
      // An account removed since is still the one that decided.
      name: names.get(row.id) || row.id,
      caption: null,
      link: consoleLink('admin', `/users/${row.id}`),
      values: [decisionsOf(row), row.deletions, row.appeals, row.verifications],
    })),
  };
}
