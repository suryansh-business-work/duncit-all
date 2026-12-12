/** One row of `PodViewersPage.rows`: a person, or every anonymous view on one row. */
export interface PodViewerRow {
  user_id: string | null;
  name: string | null;
  username: string | null;
  photo: string | null;
  anonymous: boolean;
  views: number;
  first_viewed_at: string;
  last_viewed_at: string;
}

/** What `podViewers` (and its club-admin / regional twins) answer. */
export interface PodViewersPage {
  total_views: number;
  signed_in_views: number;
  anonymous_views: number;
  untracked_views: number;
  viewers: number;
  total_rows: number;
  page: number;
  page_size: number;
  rows: PodViewerRow[];
}
