import { gql } from '@/generated/graphql';

/** What Create Pod may offer for a pod at the host's own venue. mWeb twin: own-venue/queries. */
export const HostVenueOptionsDocument = gql(`
  query MobileHostVenueOptions {
    hostVenueOptions {
      own_venue_enabled
      duncit_venue_commission_pct
      own_venue_commission_pct
      google_search_enabled
      max_images
    }
  }
`);

export const HostVenuePlaceSearchDocument = gql(`
  query MobileHostVenuePlaceSearch($query: String!, $session_token: String!, $location_id: ID) {
    hostVenuePlaceSearch(query: $query, session_token: $session_token, location_id: $location_id) {
      place_id
      primary_text
      secondary_text
    }
  }
`);

export const HostVenuePlaceDocument = gql(`
  query MobileHostVenuePlace($place_id: String!, $session_token: String) {
    hostVenuePlace(place_id: $place_id, session_token: $session_token) {
      place_id
      name
      address
      maps_url
      photos {
        url
        author_name
        author_url
      }
    }
  }
`);

/** The host's own past venues, to fill the form in one tap. */
export const MyHostVenuesDocument = gql(`
  query MobileMyHostVenues {
    myHostVenues {
      id
      name
      address
      landmark
      google_place_id
      image_urls
      review_status
    }
  }
`);
