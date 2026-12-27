import { gql, type TypedDocumentNode } from '@apollo/client';

/** A Duncit pod for pets and their people: one coming up, or a past one while none is. */
export interface StorePetPod {
  id: string;
  title: string;
  description: string;
  image_url: string;
  starts_at: string;
  ends_at: string | null;
  /** The venue's name, area and city. */
  place: string;
  /** The ticket price in rupees; 0 for a free pod. */
  price: number;
  sold_out: boolean;
  /** Over: shown as a look back, with nothing to book. */
  ended: boolean;
  perks: string[];
  club_slug: string;
  pod_slug: string;
}

export const STORE_PET_PODS: TypedDocumentNode<{ storePetPods: StorePetPod[] }, { limit: number }> = gql`
  query EcommStorePetPods($limit: Int) {
    storePetPods(limit: $limit, include_past: true) {
      id
      title
      description
      image_url
      starts_at
      ends_at
      place
      price
      sold_out
      ended
      perks
      club_slug
      pod_slug
    }
  }
`;
