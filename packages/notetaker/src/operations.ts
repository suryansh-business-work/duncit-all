import { gql } from '@apollo/client';
import type {
  NotetakerAvailability,
  NotetakerDelivery,
  NotetakerHealth,
  NotetakerMeeting,
  NotetakerSettings,
  NotetakerTranscriptLine,
} from '@duncit/gql-types';

/** Every Meeting Notetaker operation the portals send. Fields are only what a screen shows. */

const ROW = gql`
  fragment NotetakerMeetingRowFields on NotetakerMeeting {
    id
    title
    status
    bot_name
    scheduled_at
    started_at
    duration_seconds
    participants
    owner_name
    notes_status
    link {
      kind
      entity_type
      entity_id
      label
    }
  }
`;

const DETAIL = gql`
  fragment NotetakerMeetingDetailFields on NotetakerMeeting {
    ...NotetakerMeetingRowFields
    source
    meeting_url
    failure_reason
    auto_join
    admitted_at
    ended_at
    language
    consent_confirmed_by
    consent_confirmed_at
    notes_error
    reviewed_by
    reviewed_at
    crm_activity_id
    segments_total
    segments_done
    transcript_ready
    has_recording
    notes {
      summary
      decisions
      blockers
      requirements
      objections
      commitments
      follow_ups
      completed_work
      outputs
      action_items {
        text
        owner
        due
        done
      }
    }
    events {
      at
      action
      by
      note
    }
  }
  ${ROW}
`;

const AVAILABILITY_FIELDS = gql`
  fragment NotetakerAvailabilityFields on NotetakerAvailability {
    enabled
    reason
    bot_name
    calendar_connected
    calendar_email
    calendar_auto_join
    sees_all
  }
`;

const SETTINGS_FIELDS = gql`
  fragment NotetakerSettingsFields on NotetakerSettings {
    enabled
    sources {
      source
      enabled
      bot_name
      language
      notes_language
      consent_message
      mom_sections
      deliveries {
        id
        label
        enabled
        channel
        content
        targets
        include_owner
        trigger
        schedule
        delay_minutes
        at_time
        whatsapp_campaign
      }
    }
    max_concurrent
    max_minutes
    segment_seconds
    alone_minutes
    no_show_minutes
    admission_minutes
    silence_minutes
    silence_warning_minutes
    silence_message
    alert_email
    audio_retention_hours
    transcript_retention_days
    pause_cpu_percent
    pause_memory_percent
    min_free_disk_gb
    max_queue
    default_language
    consent_message
    updated_at
  }
`;

export const NOTETAKER_MEETINGS_TABLE = gql`
  query NotetakerMeetingsTable($source: NotetakerSource!, $bucket: NotetakerBucket, $link_entity_id: ID, $query: TableQueryInput) {
    notetakerMeetingsTable(source: $source, bucket: $bucket, link_entity_id: $link_entity_id, query: $query) {
      rows {
        ...NotetakerMeetingRowFields
      }
      total
    }
  }
  ${ROW}
`;

export const NOTETAKER_MEETING = gql`
  query NotetakerMeeting($id: ID!) {
    notetakerMeeting(id: $id) {
      ...NotetakerMeetingDetailFields
    }
  }
  ${DETAIL}
`;

/** What a meeting's rules sent (or will send) to others, and how each message went. */
export const NOTETAKER_DELIVERIES = gql`
  query NotetakerDeliveries($meeting_id: ID!) {
    notetakerDeliveries(meeting_id: $meeting_id) {
      id
      meeting_id
      rule_id
      rule_label
      channel
      content
      target
      run_at
      status
      attempts
      error
      sent_at
    }
  }
`;

export const NOTETAKER_TRANSCRIPT = gql`
  query NotetakerTranscript($id: ID!, $search: String) {
    notetakerTranscript(id: $id, search: $search) {
      start_ms
      speaker
      text
    }
  }
`;

export const NOTETAKER_EXPORT = gql`
  query NotetakerExport($id: ID!, $format: NotetakerExportFormat!) {
    notetakerExport(id: $id, format: $format)
  }
`;

export const NOTETAKER_AVAILABILITY = gql`
  query NotetakerAvailability($source: NotetakerSource!) {
    notetakerAvailability(source: $source) {
      ...NotetakerAvailabilityFields
    }
  }
  ${AVAILABILITY_FIELDS}
`;

export const NOTETAKER_SETTINGS = gql`
  query NotetakerSettings {
    notetakerSettings {
      ...NotetakerSettingsFields
    }
  }
  ${SETTINGS_FIELDS}
`;

export const NOTETAKER_HEALTH = gql`
  query NotetakerHealth {
    notetakerHealth {
      worker_configured
      worker_reachable
      worker_error
      login_state
      login_checked_at
      worker_active
      worker_max
      worker_cpu_percent
      worker_memory_percent
      worker_disk_free_gb
      host_cpu_percent
      host_memory_percent
      host_disk_free_gb
      paused
      pause_reason
      queue {
        status
        count
      }
      meetings_today
      failed_today
      ai_cost_today_usd
      checked_at
    }
  }
`;

export const SCHEDULE_NOTETAKER_MEETING = gql`
  mutation ScheduleNotetakerMeeting($input: NotetakerScheduleInput!) {
    scheduleNotetakerMeeting(input: $input) {
      id
    }
  }
`;

/** The meeting-level mutations: each answers with the meeting, so the open detail repaints from the cache. */
export const JOIN_NOTETAKER_NOW = gql`
  mutation JoinNotetakerNow($id: ID!) {
    joinNotetakerNow(id: $id) {
      ...NotetakerMeetingDetailFields
    }
  }
  ${DETAIL}
`;

export const STOP_NOTETAKER_MEETING = gql`
  mutation StopNotetakerMeeting($id: ID!) {
    stopNotetakerMeeting(id: $id) {
      ...NotetakerMeetingDetailFields
    }
  }
  ${DETAIL}
`;

export const CANCEL_NOTETAKER_MEETING = gql`
  mutation CancelNotetakerMeeting($id: ID!) {
    cancelNotetakerMeeting(id: $id) {
      ...NotetakerMeetingDetailFields
    }
  }
  ${DETAIL}
`;

export const RETRY_NOTETAKER_MEETING = gql`
  mutation RetryNotetakerMeeting($id: ID!) {
    retryNotetakerMeeting(id: $id) {
      ...NotetakerMeetingDetailFields
    }
  }
  ${DETAIL}
`;

export const REGENERATE_NOTETAKER_NOTES = gql`
  mutation RegenerateNotetakerNotes($id: ID!) {
    regenerateNotetakerNotes(id: $id) {
      ...NotetakerMeetingDetailFields
    }
  }
  ${DETAIL}
`;

export const UPDATE_NOTETAKER_NOTES = gql`
  mutation UpdateNotetakerNotes($id: ID!, $notes: NotetakerNotesInput!) {
    updateNotetakerNotes(id: $id, notes: $notes) {
      ...NotetakerMeetingDetailFields
    }
  }
  ${DETAIL}
`;

export const REVIEW_NOTETAKER_NOTES = gql`
  mutation ReviewNotetakerNotes($id: ID!, $save_to_crm: Boolean!) {
    reviewNotetakerNotes(id: $id, save_to_crm: $save_to_crm) {
      ...NotetakerMeetingDetailFields
    }
  }
  ${DETAIL}
`;

export const RETRY_NOTETAKER_DELIVERY = gql`
  mutation RetryNotetakerDelivery($id: ID!) {
    retryNotetakerDelivery(id: $id) {
      id
      status
      attempts
      error
      run_at
    }
  }
`;

export const CANCEL_NOTETAKER_DELIVERY = gql`
  mutation CancelNotetakerDelivery($id: ID!) {
    cancelNotetakerDelivery(id: $id) {
      id
      status
      attempts
      error
      run_at
    }
  }
`;

/** A signed link to play or download the recording; asking for it is written on the meeting. */
export const OPEN_NOTETAKER_RECORDING = gql`
  mutation OpenNotetakerRecording($id: ID!, $download: Boolean!) {
    openNotetakerRecording(id: $id, download: $download) {
      url
      expires_at
    }
  }
`;

export const DELETE_NOTETAKER_MEETING = gql`
  mutation DeleteNotetakerMeeting($id: ID!) {
    deleteNotetakerMeeting(id: $id)
  }
`;

export const CONNECT_NOTETAKER_CALENDAR = gql`
  mutation ConnectNotetakerCalendar($source: NotetakerSource!) {
    connectNotetakerCalendar(source: $source)
  }
`;

export const DISCONNECT_NOTETAKER_CALENDAR = gql`
  mutation DisconnectNotetakerCalendar {
    disconnectNotetakerCalendar
  }
`;

export const SET_NOTETAKER_CALENDAR_AUTO_JOIN = gql`
  mutation SetNotetakerCalendarAutoJoin($source: NotetakerSource!, $enabled: Boolean!) {
    setNotetakerCalendarAutoJoin(source: $source, enabled: $enabled) {
      ...NotetakerAvailabilityFields
    }
  }
  ${AVAILABILITY_FIELDS}
`;

export const SYNC_NOTETAKER_CALENDAR = gql`
  mutation SyncNotetakerCalendar($source: NotetakerSource!) {
    syncNotetakerCalendar(source: $source)
  }
`;

export const UPDATE_NOTETAKER_SETTINGS = gql`
  mutation UpdateNotetakerSettings($input: NotetakerSettingsInput!) {
    updateNotetakerSettings(input: $input) {
      ...NotetakerSettingsFields
    }
  }
  ${SETTINGS_FIELDS}
`;

/** A row of a meeting list: what the table shows. */
export type NotetakerMeetingRow = Pick<
  NotetakerMeeting,
  'id' | 'title' | 'status' | 'bot_name' | 'scheduled_at' | 'started_at' | 'duration_seconds' | 'participants' | 'owner_name' | 'notes_status' | 'link'
>;

/** One meeting as the detail page reads it. */
export type NotetakerMeetingDetail = NotetakerMeetingRow &
  Pick<
    NotetakerMeeting,
    | 'source'
    | 'meeting_url'
    | 'failure_reason'
    | 'auto_join'
    | 'admitted_at'
    | 'ended_at'
    | 'language'
    | 'consent_confirmed_by'
    | 'consent_confirmed_at'
    | 'notes'
    | 'notes_status'
    | 'notes_error'
    | 'reviewed_by'
    | 'reviewed_at'
    | 'crm_activity_id'
    | 'segments_total'
    | 'segments_done'
    | 'transcript_ready'
    | 'has_recording'
    | 'events'
  >;

/** A row of the Deliveries tab. */
export type NotetakerDeliveryRow = Pick<
  NotetakerDelivery,
  'id' | 'meeting_id' | 'rule_id' | 'rule_label' | 'channel' | 'content' | 'target' | 'run_at' | 'status' | 'attempts' | 'error' | 'sent_at'
>;

export type NotetakerTranscriptRow = Pick<NotetakerTranscriptLine, 'start_ms' | 'speaker' | 'text'>;
export type { NotetakerAvailability, NotetakerHealth, NotetakerSettings };
