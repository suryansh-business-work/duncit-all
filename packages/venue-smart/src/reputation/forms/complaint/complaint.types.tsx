import { z } from 'zod';
import type { VenueComplaintInput } from '@duncit/gql-types';
import type { ReputationT } from '../../copy';
import { COMPLAINT_STATUSES } from '../../reputation.rules';

/** The server's complaint rules: a staff member's name up to 80 characters, an internal note up to 1000. */
export const ASSIGNEE_MAX = 80;
export const NOTE_MAX = 1000;

const tooLong = (t: ReputationT, key: 'assigneeTooLong' | 'noteTooLong', max: number) => t(`venueReputation.feedback.${key}`, { vars: { max } });

/** Move a complaint, give it to someone, or add an internal note. */
export const makeComplaintSchema = (t: ReputationT) =>
  z.object({
    status: z.enum(COMPLAINT_STATUSES),
    assignee: z.string().trim().max(ASSIGNEE_MAX, tooLong(t, 'assigneeTooLong', ASSIGNEE_MAX)),
    note: z.string().trim().max(NOTE_MAX, tooLong(t, 'noteTooLong', NOTE_MAX)),
  });

export type ComplaintValues = z.infer<ReturnType<typeof makeComplaintSchema>>;

/** What the server is sent: a blank note is left out, so no empty note is added. */
export const toComplaintInput = ({ status, assignee, note }: ComplaintValues): VenueComplaintInput => (note ? { status, assignee, note } : { status, assignee });
