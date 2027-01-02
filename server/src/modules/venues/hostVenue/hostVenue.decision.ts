/**
 * What a reviewer must say to reject a host's venue: at least one of the set
 * reasons; words of their own are optional beside them and required for Other.
 */
import { GraphQLError } from 'graphql';
import { HOST_VENUE_NOTE_MAX, HOST_VENUE_REJECT_REASONS, type HostVenueRejectReason } from './hostVenue.model';

export const HOST_VENUE_OTHER_NOTE_MIN = 5;

export interface HostVenueDecisionInput {
  approve: boolean;
  reasons?: readonly string[] | null;
  reason?: string | null;
}

function refuse(field: 'reasons' | 'reason', message: string): never {
  throw new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT', field } });
}

export function cleanDecision({ approve, reasons, reason }: HostVenueDecisionInput): {
  codes: HostVenueRejectReason[];
  note: string;
} {
  if (approve) return { codes: [], note: '' };
  const codes = HOST_VENUE_REJECT_REASONS.filter((code) => reasons?.includes(code));
  if (codes.length === 0) refuse('reasons', 'Choose why you are rejecting this venue');
  const note = (reason ?? '').trim();
  if (codes.includes('OTHER') && note.length < HOST_VENUE_OTHER_NOTE_MIN) {
    refuse('reason', `Write the reason when you choose Other (${HOST_VENUE_OTHER_NOTE_MIN} to ${HOST_VENUE_NOTE_MAX} characters)`);
  }
  if (note.length > HOST_VENUE_NOTE_MAX) refuse('reason', `Keep the description within ${HOST_VENUE_NOTE_MAX} characters`);
  return { codes, note };
}
