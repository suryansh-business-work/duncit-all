import { gql } from '@apollo/client';
import type { Translate } from '../i18n/fallback';

export interface Coworker {
  id: string;
  name: string;
  email: string;
  photo: string;
  roles: string[];
  /** Reachable off-chat. Empty when they have not given one. */
  phone: string;
  city: string;
  /** Their IANA zone, so the card can say what time it is where they are. */
  timezone: string;
  bio: string;
}

/** The six the bar offers. Any other emoji is allowed — these are just close. */
export const QUICK_REACTIONS = ['👍', '❤️', '😂', '😮', '😢', '😡'] as const;

export interface StaffReaction {
  user_id: string;
  emoji: string;
  at?: string | null;
}

/** What a link in a message turns into on screen. */
export interface StaffLinkPreview {
  url: string;
  internal: boolean;
  portal?: string | null;
  title?: string | null;
  description?: string | null;
  image?: string | null;
  has_access: boolean;
  access_note?: string | null;
}

export interface StaffMessage {
  id: string;
  from_user_id: string;
  to_user_id: string;
  text: string;
  attachment_url?: string;
  attachment_name?: string;
  attachment_type?: string;
  /** Bytes — so a reader can judge before downloading. */
  attachment_size?: number;
  /** Loudness per slice, 0-1, for a voice note waveform. */
  attachment_peaks?: number[];
  read_at?: string | null;
  edited_at?: string | null;
  deleted_at?: string | null;
  /** Who reacted and with what. Empty on a deleted message. */
  reactions?: StaffReaction[];
  /** Set when it reached one of their tabs — the second tick. */
  delivered_at?: string | null;
  reply_to_id?: string | null;
  forwarded_from?: string | null;
  pinned_at?: string | null;
  pinned_by?: string | null;
  mentions?: string[];
  created_at?: string | null;
  /**
   * Client-only, never from the server: a message being sent, or one that
   * failed and can be retried. It is what puts a clock on the first tick.
   */
  pending?: boolean;
  failed?: boolean;
}

export interface StaffCall {
  id: string;
  from_user_id: string;
  to_user_id: string;
  kind: 'AUDIO' | 'VIDEO';
  outcome: 'ANSWERED' | 'MISSED' | 'DECLINED' | 'CANCELLED';
  duration_seconds: number;
  started_at?: string | null;
  ended_at?: string | null;
  /** The mp4 it was recorded to, once FFmpeg has produced one. */
  recording_url?: string | null;
  /** When the other person allowed the recording. Without it there is no transcript. */
  recording_consent_at?: string | null;
}

export interface StaffCallTranscript {
  job: { status: string; progress: number };
  transcript: { segments: { start_ms: number; text: string }[] } | null;
  analysis: { summary: string } | null;
}

export interface StaffThread {
  peer: Coworker;
  last_text: string;
  last_at?: string | null;
  last_from_me: boolean;
  unread: number;
}

const COWORKER = `
  id
  name
  email
  photo
  roles
  phone
  city
  timezone
  bio
`;

const MESSAGE = `
  id
  from_user_id
  to_user_id
  text
  attachment_url
  attachment_name
  attachment_type
  attachment_size
  attachment_peaks
  read_at
  edited_at
  deleted_at
  reactions {
    user_id
    emoji
  }
  delivered_at
  reply_to_id
  forwarded_from
  pinned_at
  pinned_by
  mentions
  created_at
`;

export const COWORKERS = gql`
  query Coworkers($search: String, $role: String) {
    coworkers(search: $search, role: $role) {
      ${COWORKER}
    }
  }
`;

export const STAFF_THREADS = gql`
  query StaffThreads {
    staffThreads {
      peer {
        ${COWORKER}
      }
      last_text
      last_at
      last_from_me
      unread
    }
  }
`;

export const STAFF_MESSAGES = gql`
  query StaffMessages($peerId: ID!, $limit: Int, $before: String) {
    staffMessages(peer_id: $peerId, limit: $limit, before: $before) {
      ${MESSAGE}
    }
  }
`;

export const STAFF_UNREAD = gql`
  query StaffUnreadCount {
    staffUnreadCount
  }
`;

export const SEND_STAFF_MESSAGE = gql`
  mutation SendStaffMessage(
    $toUserId: ID!
    $text: String!
    $attachmentUrl: String
    $attachmentName: String
    $attachmentType: String
    $attachmentSize: Int
    $attachmentPeaks: [Float!]
  ) {
    sendStaffMessage(
      to_user_id: $toUserId
      text: $text
      attachment_url: $attachmentUrl
      attachment_name: $attachmentName
      attachment_type: $attachmentType
      attachment_size: $attachmentSize
      attachment_peaks: $attachmentPeaks
    ) {
      ${MESSAGE}
    }
  }
`;

export const EDIT_STAFF_MESSAGE = gql`
  mutation EditStaffMessage($id: ID!, $text: String!) {
    editStaffMessage(id: $id, text: $text) {
      ${MESSAGE}
    }
  }
`;

export const DELETE_STAFF_MESSAGE = gql`
  mutation DeleteStaffMessage($id: ID!) {
    deleteStaffMessage(id: $id) {
      ${MESSAGE}
    }
  }
`;

export const REACT_TO_STAFF_MESSAGE = gql`
  mutation ReactToStaffMessage($id: ID!, $emoji: String!) {
    reactToStaffMessage(id: $id, emoji: $emoji) {
      ${MESSAGE}
    }
  }
`;

export const FORWARD_STAFF_MESSAGE = gql`
  mutation ForwardStaffMessage($id: ID!, $toUserId: ID!) {
    forwardStaffMessage(id: $id, to_user_id: $toUserId) {
      ${MESSAGE}
    }
  }
`;

export const PIN_STAFF_MESSAGE = gql`
  mutation PinStaffMessage($id: ID!) {
    pinStaffMessage(id: $id) {
      ${MESSAGE}
    }
  }
`;

export const PINNED_STAFF_MESSAGES = gql`
  query PinnedStaffMessages($peerId: ID!) {
    pinnedStaffMessages(peer_id: $peerId) {
      ${MESSAGE}
    }
  }
`;

export const SEARCH_STAFF_MESSAGES = gql`
  query SearchStaffMessages($peerId: ID!, $filter: StaffSearchInput) {
    searchStaffMessages(peer_id: $peerId, filter: $filter) {
      ${MESSAGE}
    }
  }
`;

export const STAFF_LINK_PREVIEW = gql`
  query StaffLinkPreview($url: String!) {
    staffLinkPreview(url: $url) {
      url
      internal
      portal
      title
      description
      image
      has_access
      access_note
    }
  }
`;

export const STAFF_CALLS = gql`
  query StaffCalls($peerId: ID!, $limit: Int) {
    staffCalls(peer_id: $peerId, limit: $limit) {
      id
      from_user_id
      to_user_id
      kind
      outcome
      duration_seconds
      started_at
      ended_at
      recording_url
      recording_consent_at
    }
  }
`;

export const STAFF_CALL_TRANSCRIPT = gql`
  query StaffCallTranscript($callId: String!) {
    speechForSource(integration: "staff_call", source_id: $callId) {
      job {
        id
        status
        progress
      }
      transcript {
        id
        segments {
          start_ms
          text
        }
      }
      analysis {
        summary
      }
    }
  }
`;

export const ATTACH_CALL_RECORDING = gql`
  mutation AttachStaffCallRecording($callId: ID!, $url: String!) {
    attachStaffCallRecording(call_id: $callId, url: $url)
  }
`;

export interface StaffChatState {
  panel_open: boolean;
  role_filter: string;
  open_peer_id: string | null;
  density: string;
  bubble_color: string;
  font_size: number;
  time_zone: string;
  enter_to_send: boolean;
  mic_id: string;
  cam_id: string;
  mic_label: string;
  cam_label: string;
}

const CHAT_STATE = `
  panel_open
  role_filter
  open_peer_id
  density
  bubble_color
  font_size
  time_zone
  enter_to_send
  mic_id
  cam_id
  mic_label
  cam_label
`;

export const STAFF_CHAT_STATE = gql`
  query StaffChatState {
    staffChatState {
      ${CHAT_STATE}
    }
  }
`;

export const SAVE_STAFF_CHAT_STATE = gql`
  mutation SaveStaffChatState($input: StaffChatStateInput!) {
    saveStaffChatState(input: $input) {
      ${CHAT_STATE}
    }
  }
`;

export interface StaffMessageEdit {
  text: string;
  at?: string | null;
}

export const STAFF_MESSAGE_EDITS = gql`
  query StaffMessageEdits($id: ID!) {
    staffMessageEdits(id: $id) {
      text
      at
    }
  }
`;

export const STAFF_PRESENCE = gql`
  query StaffPresence {
    staffPresence {
      user_id
      status
      since
      last_seen
    }
  }
`;

/**
 * How this browser should try to reach the other one.
 *
 * Asked of the server rather than compiled in: a TURN relay carries credentials,
 * and the answer can change without rebuilding seventeen consoles.
 */
export const STAFF_CALL_ICE = gql`
  query StaffCallIceServers {
    staffCallIceServers {
      urls
      username
      credential
    }
  }
`;

/** The Maps key for the location preview. Already public — see the server. */
export const PUBLIC_CLIENT_CONFIG = gql`
  query StaffChatPublicClientConfig {
    publicClientConfig {
      google_maps_api_key
    }
  }
`;

export const CLEAR_STAFF_THREAD = gql`
  mutation ClearStaffThread($peerId: ID!) {
    clearStaffThread(peer_id: $peerId)
  }
`;

export const MARK_THREAD_READ = gql`
  mutation MarkStaffThreadRead($peerId: ID!) {
    markStaffThreadRead(peer_id: $peerId)
  }
`;

/**
 * Turn an uploaded recording into an mp4.
 *
 * force_transcode is what makes this correct for a recording rather than a
 * compression: the browser hands us webm, and without the flag a surface with
 * compression switched off would hand that webm straight back.
 */
export const START_VIDEO_COMPRESSION = gql`
  mutation StartCallRecordingConversion($remoteUrl: String!, $folder: String, $surface: String) {
    startVideoCompression(
      remote_url: $remoteUrl
      folder: $folder
      surface: $surface
      force_transcode: true
    ) {
      job_id
      status
      pct
      url
      error
    }
  }
`;

export const VIDEO_COMPRESSION_JOB = gql`
  query CallRecordingConversion($jobId: String!) {
    videoCompressionJob(job_id: $jobId) {
      job_id
      status
      pct
      url
      error
    }
  }
`;

/**
 * The consoles a coworker can be filtered by.
 *
 * The same keys the server admits to the directory, in the order the sidebar
 * lists the portals — "who is on the finance team" is the question this answers.
 */
export const ROLE_FILTERS = [
  { value: '', labelKey: 'shell.chat.list.everyone' },
  { value: 'SUPER_ADMIN', labelKey: 'shell.chat.team.admin' },
  { value: 'TECH_MANAGER', labelKey: 'shell.chat.team.tech' },
  { value: 'PRODUCTS_MANAGER', labelKey: 'shell.chat.team.products' },
  { value: 'MARKETING_MANAGER', labelKey: 'shell.chat.team.marketing' },
  { value: 'CRM_MANAGER', labelKey: 'shell.chat.team.crm' },
  { value: 'CHALLENGE_MANAGER', labelKey: 'shell.chat.team.challenges' },
  { value: 'AI_MANAGER', labelKey: 'shell.chat.team.ai' },
  { value: 'WEBSITE_MANAGER', labelKey: 'shell.chat.team.website' },
  { value: 'HR_MANAGER', labelKey: 'shell.chat.team.hr' },
  { value: 'FINANCE_MANAGER', labelKey: 'shell.chat.team.finance' },
  { value: 'DEVELOPERS_MANAGER', labelKey: 'shell.chat.team.developers' },
  { value: 'LEGAL_MANAGER', labelKey: 'shell.chat.team.legal' },
  { value: 'ONBOARDING_MANAGER', labelKey: 'shell.chat.team.onboarding' },
  { value: 'EMPLOYEE', labelKey: 'shell.chat.team.employee' },
  { value: 'SUPPORT_MANAGER', labelKey: 'shell.chat.team.support' },
  { value: 'ADS_MANAGER', labelKey: 'shell.chat.team.ads' },
  { value: 'COMMUNICATIONS_MANAGER', labelKey: 'shell.chat.team.communications' },
  { value: 'LOGS_MANAGER', labelKey: 'shell.chat.team.logs' },
  { value: 'ANALYTICS_MANAGER', labelKey: 'shell.chat.team.analytics' },
  { value: 'ECOMM_STORE_MANAGER', labelKey: 'shell.chat.team.ecommerce' },
  { value: 'LOCALIZATION_MANAGER', labelKey: 'shell.chat.team.localization' },
  { value: 'TARGETS_MANAGER', labelKey: 'shell.chat.team.targets' },
  { value: 'GIG_JOBS_MANAGER', labelKey: 'shell.chat.team.gigJobs' },
  { value: 'MCP_MANAGER', labelKey: 'shell.chat.team.mcp' },
  { value: 'LOYALTY_MANAGER', labelKey: 'shell.chat.team.loyalty' },
  { value: 'TESTS_MANAGER', labelKey: 'shell.chat.team.tests' },
  { value: 'INTEL_MANAGER', labelKey: 'shell.chat.team.intel' },
  { value: 'UPLOADS_MANAGER', labelKey: 'shell.chat.team.uploads' },
  { value: 'WORKFLOWS_MANAGER', labelKey: 'shell.chat.team.workflows' },
  { value: 'AGENTS_MANAGER', labelKey: 'shell.chat.team.agents' },
  { value: 'ENGAGEMENT_MANAGER', labelKey: 'shell.chat.team.engagement' },
  { value: 'LEARNING_MANAGER', labelKey: 'shell.chat.team.learning' },
];

/** Label KEYS for the chips under a coworker's name, by role. */
const ROLE_LABEL_KEY: Record<string, string> = Object.fromEntries(
  ROLE_FILTERS.filter((r) => r.value).map((r) => [r.value, r.labelKey])
);

/**
 * A role as the reader's language names it.
 *
 * A role this table has not caught up with is shown as the server sent it — a
 * raw key is still an answer to "which console", and a blank chip is not.
 */
export const roleLabel = (role: string, t: Translate): string => {
  const key = ROLE_LABEL_KEY[role];
  return key ? t(key) : role;
};
