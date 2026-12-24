import type {
  CrmAppNotetakerAvailabilityQuery,
  CrmAppNotetakerDeliveriesQuery,
  CrmAppNotetakerMeetingQuery,
  CrmAppNotetakerMeetingsQuery,
} from '@/generated/graphql/graphql';

/** One row of a meeting list. */
export type MeetingRowData = CrmAppNotetakerMeetingsQuery['notetakerMeetingsTable']['rows'][number];

/** One meeting, as its detail screen reads it. */
export type MeetingDetail = CrmAppNotetakerMeetingQuery['notetakerMeeting'];

/** One message a send rule sent (or will send) for a meeting. */
export type DeliveryRow = CrmAppNotetakerDeliveriesQuery['notetakerDeliveries'][number];

/** What the CRM console's note taker may do right now. */
export type Availability = CrmAppNotetakerAvailabilityQuery['notetakerAvailability'];
