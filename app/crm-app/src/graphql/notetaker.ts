import { gql } from '@/generated/graphql';

/**
 * CRM › Note Taker — the portal page's own operations, always for the CRM
 * console (source CRM): the meeting list (one tab per bucket, or one lead's
 * meetings), one meeting, its transcript and export, the bot's actions and
 * the Google Calendar connection.
 */
export const CrmAppNotetakerAvailabilityDocument = gql(`
  query CrmAppNotetakerAvailability($source: NotetakerSource!) {
    notetakerAvailability(source: $source) {
      enabled reason bot_name calendar_connected calendar_email calendar_auto_join sees_all
    }
  }
`);

export const CrmAppNotetakerMeetingsDocument = gql(`
  query CrmAppNotetakerMeetings(
    $source: NotetakerSource!
    $bucket: NotetakerBucket
    $link_entity_id: ID
    $query: TableQueryInput
  ) {
    notetakerMeetingsTable(source: $source, bucket: $bucket, link_entity_id: $link_entity_id, query: $query) {
      total
      rows {
        id title status bot_name scheduled_at created_at duration_seconds owner_name notes_status
        failure_reason
        link { kind entity_type entity_id label }
      }
    }
  }
`);

export const CrmAppNotetakerMeetingDocument = gql(`
  query CrmAppNotetakerMeeting($id: ID!) {
    notetakerMeeting(id: $id) {
      id title meeting_url bot_name status failure_reason auto_join scheduled_at started_at
      admitted_at ended_at duration_seconds participants language owner_name
      consent_confirmed_by consent_confirmed_at notes_status notes_error reviewed_by reviewed_at
      crm_activity_id segments_total segments_done transcript_ready has_recording created_at
      link { kind entity_type entity_id label }
      notes {
        summary decisions blockers requirements objections commitments follow_ups completed_work outputs
        action_items { text owner due done }
      }
      events { at action by note }
    }
  }
`);

export const CrmAppNotetakerTranscriptDocument = gql(`
  query CrmAppNotetakerTranscript($id: ID!, $search: String) {
    notetakerTranscript(id: $id, search: $search) { start_ms end_ms speaker text }
  }
`);

export const CrmAppNotetakerExportDocument = gql(`
  query CrmAppNotetakerExport($id: ID!, $format: NotetakerExportFormat!) {
    notetakerExport(id: $id, format: $format)
  }
`);

export const CrmAppNotetakerRecordingDocument = gql(`
  mutation CrmAppNotetakerRecording($id: ID!, $download: Boolean!) {
    openNotetakerRecording(id: $id, download: $download) { url expires_at }
  }
`);

export const CrmAppScheduleNotetakerDocument = gql(`
  mutation CrmAppScheduleNotetaker($input: NotetakerScheduleInput!) {
    scheduleNotetakerMeeting(input: $input) { id status }
  }
`);

export const CrmAppNotetakerJoinNowDocument = gql(`
  mutation CrmAppNotetakerJoinNow($id: ID!) {
    joinNotetakerNow(id: $id) { id status }
  }
`);

export const CrmAppNotetakerStopDocument = gql(`
  mutation CrmAppNotetakerStop($id: ID!) {
    stopNotetakerMeeting(id: $id) { id status }
  }
`);

export const CrmAppNotetakerCancelDocument = gql(`
  mutation CrmAppNotetakerCancel($id: ID!) {
    cancelNotetakerMeeting(id: $id) { id status }
  }
`);

export const CrmAppNotetakerRetryDocument = gql(`
  mutation CrmAppNotetakerRetry($id: ID!) {
    retryNotetakerMeeting(id: $id) { id status }
  }
`);

export const CrmAppNotetakerRegenerateDocument = gql(`
  mutation CrmAppNotetakerRegenerate($id: ID!) {
    regenerateNotetakerNotes(id: $id) { id notes_status }
  }
`);

export const CrmAppNotetakerUpdateNotesDocument = gql(`
  mutation CrmAppNotetakerUpdateNotes($id: ID!, $notes: NotetakerNotesInput!) {
    updateNotetakerNotes(id: $id, notes: $notes) { id }
  }
`);

export const CrmAppNotetakerReviewDocument = gql(`
  mutation CrmAppNotetakerReview($id: ID!, $save_to_crm: Boolean!) {
    reviewNotetakerNotes(id: $id, save_to_crm: $save_to_crm) { id reviewed_at crm_activity_id }
  }
`);

export const CrmAppNotetakerDeleteDocument = gql(`
  mutation CrmAppNotetakerDelete($id: ID!) {
    deleteNotetakerMeeting(id: $id)
  }
`);

export const CrmAppNotetakerConnectCalendarDocument = gql(`
  mutation CrmAppNotetakerConnectCalendar($source: NotetakerSource!) {
    connectNotetakerCalendar(source: $source)
  }
`);

export const CrmAppNotetakerDisconnectCalendarDocument = gql(`
  mutation CrmAppNotetakerDisconnectCalendar {
    disconnectNotetakerCalendar
  }
`);

export const CrmAppNotetakerAutoJoinDocument = gql(`
  mutation CrmAppNotetakerAutoJoin($source: NotetakerSource!, $enabled: Boolean!) {
    setNotetakerCalendarAutoJoin(source: $source, enabled: $enabled) { calendar_auto_join }
  }
`);

export const CrmAppNotetakerSyncCalendarDocument = gql(`
  mutation CrmAppNotetakerSyncCalendar($source: NotetakerSource!) {
    syncNotetakerCalendar(source: $source)
  }
`);

/** What the CRM console's send rules sent (or will send) to others for one meeting. */
export const CrmAppNotetakerDeliveriesDocument = gql(`
  query CrmAppNotetakerDeliveries($meeting_id: ID!) {
    notetakerDeliveries(meeting_id: $meeting_id) {
      id rule_id rule_label channel content target run_at status attempts error sent_at
    }
  }
`);

export const CrmAppNotetakerDeliveryRetryDocument = gql(`
  mutation CrmAppNotetakerDeliveryRetry($id: ID!) {
    retryNotetakerDelivery(id: $id) { id status attempts error run_at }
  }
`);

export const CrmAppNotetakerDeliveryCancelDocument = gql(`
  mutation CrmAppNotetakerDeliveryCancel($id: ID!) {
    cancelNotetakerDelivery(id: $id) { id status attempts error run_at }
  }
`);
