import { skipToken, useQuery } from '@apollo/client/react';
import { toLeaveRequestInput, type makeLeaveRequestSchema } from '@duncit/forms/schemas';
import { MY_LEAVE_PREVIEW, type LeavePreviewRecord, type MyLeavePreviewData, type MyLeavePreviewVars } from '../queries';
import type { ApplyLeaveFormValues } from './apply-leave.types';

export interface LeavePreviewState {
  /** False until the form would pass validation — nothing is asked before then. */
  ready: boolean;
  loading: boolean;
  preview: LeavePreviewRecord | null;
  error: unknown;
}

/**
 * What the request on screen would cost, from the server's own day count
 * (weekly offs, holidays, half days) and balance. Asked only once the form is
 * valid, and the reason is left out so typing it never re-asks.
 */
export function useLeavePreview(
  schema: ReturnType<typeof makeLeaveRequestSchema>,
  values: ApplyLeaveFormValues,
  requestId: string,
): LeavePreviewState {
  const parsed = schema.safeParse(values);
  const input = parsed.success ? { ...toLeaveRequestInput(parsed.data, requestId), reason: null } : null;
  const { data, loading, error } = useQuery<MyLeavePreviewData, MyLeavePreviewVars>(
    MY_LEAVE_PREVIEW,
    input ? { variables: { input }, fetchPolicy: 'network-only' } : skipToken,
  );
  if (!input) return { ready: false, loading: false, preview: null, error: undefined };
  return { ready: true, loading, preview: data?.myLeavePreview ?? null, error };
}
