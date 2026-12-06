import { DEFAULT_DIAL_CODE } from '@duncit/utils';
import type { BookingCopy } from '../copy';
import type { ContactDetails } from '../flow';

export interface DetailsFormProps {
  graphqlUrl: string;
  /** The main site, where each signup policy is published at /policies/<slug>. */
  mainSiteUrl: string;
  copy: BookingCopy;
  /** What the visitor typed before, when they come back to this step. */
  initial: ContactDetails | null;
  onSubmit: (details: ContactDetails) => void;
}

export const EMPTY_DETAILS: ContactDetails = {
  name: '',
  email: '',
  phone_extension: DEFAULT_DIAL_CODE,
  phone_number: '',
  notes: '',
  create_account: false,
  age_confirmed: false,
  accepted_policy_ids: [],
};
