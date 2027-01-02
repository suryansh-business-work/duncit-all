import { useEffect, useState } from 'react';
import { logs } from '@duncit/logs';
import type { PublicGrievanceOfficer } from '@duncit/utils';

import { GrievanceOfficerDocument } from '@/graphql/grievance';
import { graphqlRequest } from '@/services/graphql.client';

/** The Grievance Officer the admin settings name. Undefined until it loads. */
export function useGrievanceContact(): PublicGrievanceOfficer | undefined {
  const [officer, setOfficer] = useState<PublicGrievanceOfficer>();

  useEffect(() => {
    let alive = true;
    graphqlRequest<{ grievanceOfficer: PublicGrievanceOfficer }>(GrievanceOfficerDocument)
      .then((data) => alive && setOfficer(data.grievanceOfficer))
      .catch((error: unknown) => logs.mobileApp.warn('grievance-contact', 'load', { error }));
    return () => {
      alive = false;
    };
  }, []);

  return officer;
}
