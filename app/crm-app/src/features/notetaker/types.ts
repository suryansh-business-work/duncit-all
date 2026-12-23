import type {
  CrmAppNotetakerAvailabilityQuery,
  CrmAppNotetakerMeetingQuery,
  CrmAppNotetakerMeetingsQuery,
} from '@/generated/graphql/graphql';

/** One row of a meeting list. */
export type MeetingRowData = CrmAppNotetakerMeetingsQuery['notetakerMeetingsTable']['rows'][number];

/** One meeting, as its detail screen reads it. */
export type MeetingDetail = CrmAppNotetakerMeetingQuery['notetakerMeeting'];

/** What the CRM console's note taker may do right now. */
export type Availability = CrmAppNotetakerAvailabilityQuery['notetakerAvailability'];
