import type { ResultOf } from '@graphql-typed-document-node/core';

import type {
  CrmAppApproveCandidatesDocument,
  CrmAppDiscoveryJobsDocument,
  CrmAppLeadCandidateDocument,
  CrmAppLeadCandidatesDocument,
} from '@/graphql/leadResearch';

/** The Lead Research answers, as the screen's parts read them. */
export type CandidateRowData = ResultOf<
  typeof CrmAppLeadCandidatesDocument
>['crmLeadCandidatesTable']['rows'][number];
export type Candidate = NonNullable<
  ResultOf<typeof CrmAppLeadCandidateDocument>['crmLeadCandidate']
>;
export type DiscoveryJob = ResultOf<
  typeof CrmAppDiscoveryJobsDocument
>['crmLeadDiscoveryJobs'][number];
export type ApprovalOutcome = ResultOf<
  typeof CrmAppApproveCandidatesDocument
>['approveCrmLeadCandidates'][number];
