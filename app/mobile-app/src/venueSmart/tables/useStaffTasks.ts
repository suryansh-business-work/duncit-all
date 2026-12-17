import { useCallback } from 'react';
import { newestVenueStaffTasksFirst } from '@duncit/utils';

import { graphqlRequest } from '@/services/graphql.client';

import {
  AcceptVenueSmartStaffTaskDocument,
  CompleteVenueSmartStaffTaskDocument,
  VenueSmartStaffTasksDocument,
} from './queries';
import type { StaffTask } from './tableModel';
import { useFloorAction, useFloorQuery } from './useFloorQuery';

/**
 * The staff's open and taken tasks for the picked venue (newest first), with
 * Accept and Done. Mounted only while STAFF_TASKS is on.
 */
export function useStaffTasks(venueId: string) {
  const fetcher = useCallback(async (): Promise<StaffTask[]> => {
    const data = await graphqlRequest(
      VenueSmartStaffTasksDocument,
      { venue_id: venueId },
      { auth: true },
    );
    return newestVenueStaffTasksFirst(data.venueStaffTasks.tasks);
  }, [venueId]);
  const query = useFloorQuery(fetcher, 'loadStaffTasks');
  const { busy, error: actionError, run } = useFloorAction('staffTask');
  const { reload } = query;

  /** Accept a task (done false) or finish it (done true), then reload the list. */
  const settle = useCallback(
    async (id: string, done: boolean) => {
      const send = () =>
        done
          ? graphqlRequest(CompleteVenueSmartStaffTaskDocument, { id }, { auth: true })
          : graphqlRequest(AcceptVenueSmartStaffTaskDocument, { id }, { auth: true });
      if (await run(id, send, 'venueSmartFloor.tasks.failed')) await reload();
    },
    [run, reload],
  );

  return { ...query, busy, actionError, settle };
}
