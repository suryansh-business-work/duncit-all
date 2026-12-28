import { useCallback, useEffect, useState } from 'react';
import type {
  GrievanceDraft,
  PublicGrievanceOfficer,
  PublicLegalInfo,
  SubmittedGrievance,
  TrackedGrievance,
} from '@duncit/utils';

import {
  GrievanceOfficerDocument,
  LegalInfoDocument,
  MyGrievancesDocument,
  SubmitGrievanceDocument,
} from '@/graphql/grievance';
import { graphqlRequest } from '@/services/graphql.client';
import { useRefreshRegistration } from '@/components/PullToRefresh';

/**
 * Raise a grievance.
 *
 * Sent with `auth: true` so a signed-in complaint is traceable to the account,
 * but the mutation itself does not require one — the server records whoever it
 * can and accepts the grievance either way.
 */
export async function submitGrievance(values: GrievanceDraft): Promise<SubmittedGrievance> {
  const res = await graphqlRequest<
    { submitGrievance: SubmittedGrievance },
    { input: GrievanceDraft & { source: string } }
  >(SubmitGrievanceDocument, { input: { ...values, source: 'APP' } }, { auth: true });
  return res.submitGrievance;
}

/** The published records, and the person's own grievances. */
export interface GrievanceDesk {
  /** Undefined until it loads, blank fields until Legal fills them in. */
  officer?: PublicGrievanceOfficer;
  company?: PublicLegalInfo;
  mine: TrackedGrievance[];
  refetch: () => void;
}

/**
 * Each read stands alone and a failed one leaves its card empty: the form has to
 * work whatever else does not.
 */
export function useGrievanceDesk(): GrievanceDesk {
  const [officer, setOfficer] = useState<PublicGrievanceOfficer>();
  const [company, setCompany] = useState<PublicLegalInfo>();
  const [mine, setMine] = useState<TrackedGrievance[]>([]);

  const [attempt, setAttempt] = useState(0);
  const refetch = useCallback(() => setAttempt((value) => value + 1), []);

  useEffect(() => {
    let alive = true;
    const read = <T>(request: Promise<T>, apply: (data: T) => void) =>
      request.then((data) => (alive ? apply(data) : undefined)).catch(() => undefined);

    read(
      graphqlRequest<{ grievanceOfficer: PublicGrievanceOfficer }>(GrievanceOfficerDocument),
      (data) => setOfficer(data.grievanceOfficer),
    );
    read(graphqlRequest<{ legalInfo: PublicLegalInfo }>(LegalInfoDocument), (data) =>
      setCompany(data.legalInfo),
    );
    read(
      graphqlRequest<{ myGrievances: TrackedGrievance[] }>(MyGrievancesDocument, undefined, {
        auth: true,
      }),
      (data) => setMine(data.myGrievances),
    );
    return () => {
      alive = false;
    };
  }, [attempt]);

  useRefreshRegistration(refetch);

  return { officer, company, mine, refetch };
}
