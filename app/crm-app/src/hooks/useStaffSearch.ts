import { useMemo } from 'react';

import { CrmAppAssignableUsersDocument } from '@/graphql/leadEditor';
import { useGqlQuery } from '@/hooks/useGqlQuery';
import { useDebouncedValue } from '@/screens/lead/tabs/TabsBDebounce';

/** How long typing settles before the team list is searched again (the portal's useCrmStaffSearch). */
export const STAFF_SEARCH_DEBOUNCE_MS = 250;
/** As many people as the portal's picker offers per search. */
const STAFF_LIMIT = 20;

export interface StaffUser {
  id: string;
  name: string;
  email?: string | null;
}

/** How a team member is named: their name, else their email, else their id. */
export const staffLabel = (user: StaffUser): string => user.name || user.email || user.id;

/**
 * Active CRM team members matching `search` (name or email), searched on the
 * server after typing settles. Nothing is read while `skip`.
 */
export function useStaffSearch(search: string, options: { skip: boolean; fallbackError: string }) {
  const term = useDebouncedValue(search.trim(), STAFF_SEARCH_DEBOUNCE_MS);
  const variables = useMemo(() => ({ search: term || null, limit: STAFF_LIMIT }), [term]);
  const { data, loading, error } = useGqlQuery(CrmAppAssignableUsersDocument, variables, options);
  const users: readonly StaffUser[] = data?.crmAssignableUsers ?? [];
  return { users, loading, error };
}
