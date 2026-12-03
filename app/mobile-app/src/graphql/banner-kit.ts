import { gql } from '@/generated/graphql';

/**
 * Banner Kit and Banners, for a venue owner or a host on their phone — the
 * same reads and saves `@duncit/shell`'s BannerKitPanel and PodBannersPanel
 * send from the Partner app (rule 27). The server decides who may save.
 */
export const MobileBannerKitFieldsFragment = gql(`
  fragment MobileBannerKitFields on BannerKit {
    logo_url
    instagram_handle
    collab_opt_in
    photos {
      url
      caption
    }
    event_photos {
      url
      caption
    }
    tagline
    bio
    brand_color
    suggested_photos
  }
`);

/** The owner's own venue's kit (any status). */
export const OwnerVenueBannerKitDocument = gql(`
  query MobileOwnerVenueBannerKit($venue_id: ID!) {
    myVenue(venue_id: $venue_id) {
      id
      name: venue_name
      banner_kit {
        ...MobileBannerKitFields
      }
    }
  }
`);

/** The signed-in host's own kit. */
export const OwnerHostBannerKitDocument = gql(`
  query MobileOwnerHostBannerKit {
    myHost {
      id
      name: full_name
      banner_kit {
        ...MobileBannerKitFields
      }
    }
  }
`);

export const UpdateVenueBannerKitDocument = gql(`
  mutation MobileUpdateVenueBannerKit($venue_id: ID!, $input: BannerKitInput!) {
    updateVenueBannerKit(venue_id: $venue_id, input: $input) {
      id
    }
  }
`);

export const UpdateHostBannerKitDocument = gql(`
  mutation MobileUpdateHostBannerKit($host_id: ID!, $input: BannerKitInput!) {
    updateHostBannerKit(host_id: $host_id, input: $input) {
      id
    }
  }
`);

/** A partner's next pods, soonest first — the ones worth a banner. */
export const BannerPodsDocument = gql(`
  query MobileBannerPods($query: TableQueryInput) {
    podsTable(query: $query, lifecycle: UPCOMING) {
      rows {
        id
        pod_title
        pod_date_time
      }
    }
  }
`);

/** Renders a pod's carousel slides from the pod and its venue's and host's kits. */
export const GeneratePodBannersDocument = gql(`
  mutation MobileGeneratePodBanners($pod_id: ID!) {
    generatePodBanners(pod_id: $pod_id) {
      run_id
      style
      slides {
        url
        kind
      }
    }
  }
`);
