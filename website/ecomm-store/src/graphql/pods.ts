import { gql, type TypedDocumentNode } from '@apollo/client';

/** An upcoming Duncit pod for pets and their people. */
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
  perks: string[];
  club_slug: string;
  pod_slug: string;
}

export const STORE_PET_PODS: TypedDocumentNode<{ storePetPods: StorePetPod[] }, { limit: number }> = gql`
  query EcommStorePetPods($limit: Int) {
    storePetPods(limit: $limit) {
      id
      title
      description
      image_url
      starts_at
      ends_at
      place
      price
      sold_out
      perks
      club_slug
      pod_slug
    }
  }
`;
