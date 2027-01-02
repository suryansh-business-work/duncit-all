import { gql } from '@apollo/client';
import { POD_PICKER_PRODUCT_FIELDS } from '@duncit/pod-product-picker';

export const CREATE_POD_OPTIONS = gql`
  query CreatePodOptions {
    me { user_id roles }
    clubs(filter: { is_active: true }) {
      id
      club_name
      location_id
      locality
      super_category_id
      category_id
      matched_venues_count
      matched_venues { id }
      club_description
      club_feature_images_and_videos { url type }
    }
    locations(filter: { is_active: true }) {
      id
      location_name
      city
      state
      state_code
      country
      country_code
      location_image
      location_pincode
      active_club_count
      location_zones { zone_name pincode active_club_count }
    }
    publicVenues {
      id
      owner_user_id
      location_id
      venue_name
      venue_type
      capacity
      capacity_items { label capacity }
      offer_min_guests
      offer_min_business { model amount }
      offer_min_spend
      offer_free_booking
      venue_categories { super_category_id category_id sub_category_id }
      cover_image_url
      city
      locality
      address_line1
      state
      postal_code
      country
      lat
      lng
      owner_name
      owner_phone
      owner_email
      is_active
    }
    myHost {
      id
      status
      is_active
      host_categories {
        super_category_id
        category_id
        sub_category_id
        super_category_name
        category_name
        sub_category_name
      }
    }
    # What lists every active sub the host is granted, under its Super and Category.
    superCategories: categories(filter: { level: SUPER }) {
      id
      name
      is_active
    }
    subCategories: categories(filter: { level: SUB }) {
      id
      name
      parent_id
      is_active
      min_pax
      icon
    }
    # The category chips on What fall back to the parent category's icon.
    parentCategories: categories(filter: { level: CATEGORY }) {
      id
      name
      parent_id
      is_active
      icon
    }
    availablePodProducts {
      ...PodPickerProductFields
    }
  }
  ${POD_PICKER_PRODUCT_FIELDS}
`;
export const MY_POD_DRAFT = gql`
  query MyPodDraftForEdit($draft_id: ID!) {
    myPodDraft(draft_id: $draft_id) { id payload step }
  }
`;
export const SAVE_POD_DRAFT = gql`
  mutation SavePodDraft($draft_id: ID, $input: PodDraftInput!) {
    savePodDraft(draft_id: $draft_id, input: $input) { id }
  }
`;

export const PUBLISH_POD_DRAFT = gql`
  mutation PublishPodDraft($draft_id: ID!, $input: CreatePodInput!) {
    publishPodDraft(draft_id: $draft_id, input: $input) { id venue_approval_status }
  }
`;
export const MODERATE_POD_CONTENT = gql`
  mutation ModeratePodContent($input: ModeratePodContentInput!) {
    moderatePodContent(input: $input) {
      allowed
      violations { field step type message evidence }
    }
  }
`;

/** The selected club's "View club details" dialog — rating, WhatsApp chats and
 * the admins' contact details. Read on demand for one club, so the step-1 club
 * list stays free of contact details it would otherwise carry for every row. */
export const CREATE_POD_CLUB_DETAILS = gql`
  query CreatePodClubDetails($club_doc_id: ID!) {
    club(club_doc_id: $club_doc_id) {
      id
      rating
      ratings_count
      club_whats_app_community_link
      club_whats_app_group_link
      club_admins { id name avatar_url email phone whatsapp }
    }
  }
`;

/** The Start screen's "Repeat a pod you hosted": the host's latest pods, a few
 * fields each — tapping one opens Host Again on it. */
export const CREATE_POD_RECENT_PODS = gql`
  query CreatePodRecentPods {
    myHostPodsTable(query: { page_size: 3 }) {
      rows { id pod_title locality no_of_spots pod_amount pod_type pod_images_and_videos { url type } }
    }
  }
`;
