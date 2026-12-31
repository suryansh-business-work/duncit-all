/** The fields of a pod that its cards read (the ticket, the club row, the live
 * and the previous card). Every list query selects them; one still loading or
 * an older record may lack any but its identity and title. */
export interface CardPod {
  id: string;
  pod_id: string;
  pod_title: string;
  pod_date_time?: string | null;
  pod_end_date_time?: string | null;
  pod_type?: string | null;
  pod_amount?: number | null;
  mandatory_charges_total?: number | null;
  no_of_spots?: number | null;
  seats_taken?: number | null;
  pod_attendees?: string[] | null;
  attendance?: { attended_seats?: number | null } | null;
  pod_images_and_videos?: { url: string; type?: string | null }[] | null;
  club_slug?: string | null;
  place_label?: string | null;
  place_detail?: string | null;
  locality?: string | null;
}

/** The fields of a club that its card and "A club you may like" read. */
export interface CardClub {
  id: string;
  club_name?: string | null;
  club_feature_images_and_videos?: { url: string; type?: string | null }[] | null;
  followers_count?: number | null;
  locality?: string | null;
}
