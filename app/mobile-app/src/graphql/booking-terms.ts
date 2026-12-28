import gql from 'graphql-tag';
import { BOOKING_TERMS_SDL } from '@duncit/utils';

/** The terms shown before paying. The document is shared with mWeb. */
export const BookingTermsDocument = gql(BOOKING_TERMS_SDL);
