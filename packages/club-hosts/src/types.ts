/** One host of the club — the Hosts list row (clubAdminClubHostsTable rows). */
export interface ClubHostRow {
  user_id: string;
  name: string;
  photo_url?: string | null;
  phone?: string | null;
  whatsapp?: string | null;
  email?: string | null;
  last_pod_at?: string | null;
  completed_this_month: number;
  upcoming_count: number;
  monthly_target: number;
  score: number;
  is_inactive: boolean;
  engagement_status_key: string;
  engagement_status_label: string;
}

/** Counts over every host of the club, for the header and the inactive-hosts warning. */
export interface ClubHostsSummary {
  club_id: string;
  club_name: string;
  host_count: number;
  inactive_count: number;
  inactivity_days: number;
  monthly_pod_target: number;
}

export interface HostEngagementStatusOption {
  key: string;
  label: string;
  is_active: boolean;
}

export interface HostScorePoint {
  period: string;
  completed: number;
  target: number;
  score: number;
}

/** One host of the club in full (clubAdminHostDetail). */
export interface ClubHostDetail {
  user_id: string;
  club_id: string;
  club_name: string;
  name: string;
  photo_url?: string | null;
  phone?: string | null;
  whatsapp?: string | null;
  email?: string | null;
  last_pod_at?: string | null;
  days_since_last_pod?: number | null;
  completed_this_month: number;
  upcoming_count: number;
  monthly_target: number;
  score: number;
  is_inactive: boolean;
  inactivity_days: number;
  engagement_status_key: string;
  engagement_status_label: string;
  engagement_note?: string | null;
  engagement_updated_at?: string | null;
  statuses: HostEngagementStatusOption[];
  score_history: HostScorePoint[];
}

/** A row of the host's pods (CLUB_ADMIN_HOST_PODS_TABLE) — what the Upcoming / Past lists read. */
export interface ClubHostPodRow {
  id: string;
  pod_title: string;
  club_id?: string | null;
  venue_id?: string | null;
  pod_mode?: string | null;
  pod_date_time?: string | null;
  pod_amount?: number | null;
  pod_attendees?: string[] | null;
  no_of_spots?: number | null;
  attendance?: { attended_seats: number; booked_seats: number; recorded: boolean } | null;
  is_active: boolean;
  is_deleted?: boolean | null;
  completed_at?: string | null;
  venue_approval_status?: string | null;
}
