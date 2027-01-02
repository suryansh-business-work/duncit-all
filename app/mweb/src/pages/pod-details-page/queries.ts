import { gql } from '@apollo/client';
import { VENUE_AGREEMENT_FIELDS } from '@duncit/utils';
export { default as PodDetailsSkeleton } from './PodDetailsSkeleton';

export const POD_ID_BY_SLUGS = gql`
  query PodIdBySlugs($clubSlug: String!, $podSlug: String!) {
    podBySlugs(club_slug: $clubSlug, pod_slug: $podSlug) {
      id
      pod_id
      club_slug
    }
  }
`;

export const POD_DETAILS = gql`
  query PodDetails($id: ID!) {
    pod(pod_doc_id: $id) {
      id
      pod_id
      pod_title
      pod_description
      pod_info
      pod_hashtag
      pod_images_and_videos {
        url
        type
      }
      pod_hits
      pod_hosts_id
      host_names
      pod_attendees
      pod_date_time
      pod_end_date_time
      pod_mode
      meeting_platform
      meeting_url
      meeting_notes
      pod_type
      pod_amount
      mandatory_charges_total
      pod_occurrence
      no_of_spots
      seats_taken
      seats_available
      zone_name
      club_id
      club_slug
      # Selected off the pod rather than off the clubs list beside it: the
      # admins carry contact details, and only THIS pod's club needs them.
      club {
        club_admins {
          id
          name
          avatar_url
          email
          phone
          whatsapp
        }
      }
      location_id
      venue_id
      # Set for a pod at its host's own venue; carries the member-facing warning.
      host_venue {
        name
        address
        landmark
        image_urls
        maps_url
      }
      # The venue's own label + detail. Selected for the SHARE message: without
      # them buildPodShareMessage silently drops both the "Where" and the map
      # link, which is why the shared text used to arrive as a bare URL. Native
      # has always selected them (rule 27).
      place_label
      place_detail
      what_this_pod_offers
      available_perks
      payment_terms
      place_charges {
        label
        amount
        note
        is_mandatory
      }
      # Whether to ask for the viewer's Smart Incentive at all — the offer
      # itself (its %, delay and lock) is podSmartIncentive's, per member.
      smart_incentive_enabled
      products_enabled
      product_requests {
        product_id
        product_name
        image_url
        images
        unit_cost
        quantity
        available_count
        total_cost
        free_delivery_above
        pod_shop_terms {
          returnable
          return_window_days
          ships
          delivery_fee
          free_delivery_above
        }
      }
      product_cost_total
      like_count
      liked_by_me
      comment_count
      # The venue booking's agreed terms, as THIS reader's side reads them (only
      # their payout): null for everyone but the pod's hosts and the venue's owner.
      my_venue_agreement {${VENUE_AGREEMENT_FIELDS}
      }
    }
    podMembershipState(pod_doc_id: $id) {
      pod_id
      is_member
      status
      can_backout
      can_cancel_spot
      spot_cancels_used
      spot_cancels_max
      can_join
      spots_taken
      spots_total
      seats_available
      max_seats_per_booking
      my_seats
      refund_threshold_pct
      backout_in_process
      can_cancel_backout
      backout_attempts_used
      backout_attempts_max
      backout_deduction_pct
      backout_refund_amount
      backout_refund_coins
      backout_refund_per_seat
      released_seats_pending
      membership {
        id
        status
        seats
        referral_token
        refund_status
      }
    }
    clubs {
      id
      club_id
      club_name
      club_description
      category_id
      super_category_id
      club_feature_images_and_videos {
        url
        type
      }
      club_moments {
        url
        type
      }
    }
    categories {
      id
      name
      level
      parent_id
    }
    locations {
      id
      location_name
      location_image
      location_pincode
      location_zones {
        zone_name
        pincode
      }
    }
    publicVenues { id venue_name address_line1 address_line2 locality city state country postal_code lat lng }
    publicHosts { id user_id full_name passport_photo_url }
    me { user_id saved_pod_ids }
  }
`;

export const PRODUCT_REVIEWS = gql`
  query ProductReviews($id: ID!) {
    productReviewSummary(product_id: $id) {
      average_rating
      total
      star_counts
    }
    productReviews(product_id: $id) {
      id
      user_name
      rating
      comment
      images
      up_votes
      down_votes
      my_vote
      seller_reply
      seller_reply_at
      created_at
    }
  }
`;

export const CREATE_PRODUCT_REVIEW = gql`
  mutation CreateProductReview($input: CreateProductReviewInput!) {
    createProductReview(input: $input) {
      id
    }
  }
`;

export const VOTE_PRODUCT_REVIEW = gql`
  mutation VoteProductReview($review_id: ID!, $vote: Int!) {
    voteProductReview(review_id: $review_id, vote: $vote) {
      id
      up_votes
      down_votes
      my_vote
    }
  }
`;

export const PUBLIC_PRODUCT = gql`
  query PublicInventoryProduct($id: ID!) {
    publicInventoryProduct(product_doc_id: $id) {
      id
      product_name
      brand_id
      brand_name
      short_description
      description
      image_url
      images
      size_label
      color
      height_cm
      length_cm
      breadth_cm
      weight_kg
      unit_cost
      mrp
      expiry_date
      return_window_days
      pod_shop_terms {
        returnable
        return_window_days
        ships
        delivery_fee
        free_delivery_above
        country_of_origin
        importer_details
        warranty_terms
        return_shipping
        seller {
          business_name
          address
          gstin
          phone
          email
          website
        }
        grievance_officer {
          name
          designation
          email
          phone
          address
        }
      }
      variants {
        id
        option_label
        color
        size_label
        unit_cost
        mrp
        inventory_count
        images
      }
    }
  }
`;

export const PUBLIC_BRAND = gql`
  query PublicEcommBrand($id: ID!) {
    publicEcommBrand(brand_doc_id: $id) {
      id
      brand_name
      logo_url
      cover_image_url
      tagline
      description
      website_url
      instagram_url
      product_categories
      established_year
      city
      state
      approved_product_count
    }
  }
`;

export const POD_PEOPLE = gql`
  query PodPeople($ids: [ID!]!) {
    publicUsersByIds(user_ids: $ids) {
      user_id
      full_name
      profile_photo
    }
  }
`;

/** Seats each attendee's booking holds — the "+N other members" label. */
export const POD_ATTENDEE_SEATS = gql`
  query PodAttendeeSeats($id: ID!) {
    podAttendeeSeats(pod_doc_id: $id) {
      user_id
      seats
    }
  }
`;

export const POD_SPOT_FILLS = gql`
  query PodSpotFills($id: ID!) {
    podSpotFills(pod_doc_id: $id) {
      backout_no
      backed_out_user_id
      backed_out_user_name
      backed_out_profile_photo
      replacement_user_id
      replacement_user_name
      filled_at
    }
  }
`;

export const INC_HITS = gql`
  mutation IncPodHits($id: ID!) {
    incrementPodHits(pod_doc_id: $id) { id pod_hits }
  }
`;

export const RECORD_PRODUCT_VIEW = gql`
  mutation RecordProductView($id: ID!) {
    recordProductView(product_doc_id: $id)
  }
`;

export const RECORD_PRODUCT_CLICK = gql`
  mutation RecordProductClick($id: ID!, $variant_id: String) {
    recordProductClick(product_doc_id: $id, variant_id: $variant_id)
  }
`;

export const JOIN_FREE = gql`
  mutation JoinFreePod($id: ID!, $referral: String, $seats: Int) {
    joinFreePod(pod_doc_id: $id, referral_token: $referral, seats: $seats) { id status seats }
  }
`;

/** The meeting link is handed back by a WRITE: inside the pod window a joined
 * member asking for it is marked present (VIRTUAL_JOIN), which is how a
 * virtual host gets paid. A host gets the link back without a mark. */
export const JOIN_POD_MEETING = gql`
  mutation JoinPodMeeting($id: ID!) {
    joinPodMeeting(pod_doc_id: $id) {
      meeting_url
      meeting_notes
      attendance_marked
    }
  }
`;

export const BACKOUT = gql`
  mutation BackoutPod($id: ID!, $seats: Int) {
    backoutPod(pod_doc_id: $id, seats: $seats) { id status seats referral_token refund_status }
  }
`;

/** Cancel the spot — a FREE pod's only way out (no backout, no refund). */
export const CANCEL_FREE_SPOT = gql`
  mutation CancelFreeSpot($id: ID!) {
    cancelFreeSpot(pod_doc_id: $id) { id status seats }
  }
`;

export const CANCEL_BACKOUT = gql`
  mutation CancelBackoutPod($id: ID!) {
    cancelBackoutPod(pod_doc_id: $id) { id status seats refund_status }
  }
`;

export const REDEEM = gql`
  mutation RedeemReferral($token: String!) {
    redeemPodReferral(token: $token) { id status }
  }
`;

export const TOGGLE_POD_LIKE = gql`
  mutation TogglePodLike($id: ID!) {
    togglePodLike(pod_doc_id: $id) {
      id
      like_count
      liked_by_me
    }
  }
`;

export const POD_COMMENTS = gql`
  query PodComments($id: ID!) {
    podComments(pod_doc_id: $id) {
      id
      author_id
      author_name
      author_photo
      text
      like_count
      liked_by_me
      created_at
    }
  }
`;

export const TOGGLE_POD_COMMENT_LIKE = gql`
  mutation TogglePodCommentLike($id: ID!, $comment_id: ID!) {
    togglePodCommentLike(pod_doc_id: $id, comment_id: $comment_id) {
      id
      like_count
      liked_by_me
    }
  }
`;

export const ADD_POD_COMMENT = gql`
  mutation AddPodComment($id: ID!, $text: String!) {
    addPodComment(pod_doc_id: $id, text: $text) {
      id
      author_id
      author_name
      author_photo
      text
      created_at
    }
  }
`;

export const DELETE_POD_COMMENT = gql`
  mutation DeletePodComment($id: ID!, $comment_id: ID!) {
    deletePodComment(pod_doc_id: $id, comment_id: $comment_id)
  }
`;

export const TOGGLE_SAVED_POD_DETAIL = gql`
  mutation ToggleSavedPodDetail($pod_doc_id: ID!) {
    toggleSavedPod(pod_doc_id: $pod_doc_id) {
      pod_id
      saved
      saved_pod_ids
    }
  }
`;

