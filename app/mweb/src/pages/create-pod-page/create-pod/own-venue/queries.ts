import { gql, type TypedDocumentNode } from '@apollo/client';
import type { SavedHostVenue } from '@duncit/utils';

export interface HostVenueOptions {
  /** False while no own-venue commission is configured: the choice is not offered. */
  own_venue_enabled: boolean;
  duncit_venue_commission_pct: number;
  own_venue_commission_pct: number | null;
  google_search_enabled: boolean;
  max_images: number;
}

export interface HostVenuePlaceSuggestion {
  place_id: string;
  primary_text: string;
  secondary_text: string;
}

export interface HostVenuePlace {
  place_id: string;
  name: string;
  address: string;
  maps_url: string | null;
  photos: { url: string; author_name: string; author_url: string | null }[];
}

export const HOST_VENUE_OPTIONS: TypedDocumentNode<{ hostVenueOptions: HostVenueOptions }> = gql`
  query HostVenueOptions {
    hostVenueOptions {
      own_venue_enabled
      duncit_venue_commission_pct
      own_venue_commission_pct
      google_search_enabled
      max_images
    }
  }
`;

export const HOST_VENUE_PLACE_SEARCH: TypedDocumentNode<
  { hostVenuePlaceSearch: HostVenuePlaceSuggestion[] },
  { query: string; session_token: string; location_id: string | null }
> = gql`
  query HostVenuePlaceSearch($query: String!, $session_token: String!, $location_id: ID) {
    hostVenuePlaceSearch(query: $query, session_token: $session_token, location_id: $location_id) {
      place_id
      primary_text
      secondary_text
    }
  }
`;

export const HOST_VENUE_PLACE: TypedDocumentNode<
  { hostVenuePlace: HostVenuePlace | null },
  { place_id: string; session_token: string }
> = gql`
  query HostVenuePlace($place_id: String!, $session_token: String) {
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
`;

/** The host's own past venues, to fill the form in one tap. */
export const MY_HOST_VENUES: TypedDocumentNode<{ myHostVenues: SavedHostVenue[] }> = gql`
  query MyHostVenues {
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
`;
