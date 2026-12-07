import type { BookingCopy, ContactDetails, MeetingKind, SignupPolicy } from '@duncit/earn-meeting';

export interface DetailsFormProps {
  graphqlUrl: string;
  /** The call being booked: whether an email or number may book again depends on it. */
  kind: MeetingKind;
  copy: BookingCopy;
  /** What the visitor typed before, when they come back to this step. */
  initial: ContactDetails | null;
  /** Why the booking sent the visitor back here, when it did. */
  notice?: string | null;
  onSubmit: (details: ContactDetails) => void;
}

/** The signup policies as the account switch reads them, with their load state. */
export interface PolicyList {
  list: readonly SignupPolicy[];
  loading: boolean;
  error: string | null;
  reload: () => void;
}
