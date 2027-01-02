import { gql } from '@apollo/client';

export type OfferAudience = 'ALL' | 'CITY' | 'MEMBERS';

export interface TimedOffer {
  id: string;
  code: string;
  title: string;
  message: string;
  discount_pct: number;
  audience: OfferAudience;
  sent_at: string;
  expires_at: string | null;
  is_running: boolean;
  recipient_count: number;
  delivered_count: number;
  used_count: number;
}

export interface SendTimedOfferInput {
  request_key: string;
  title: string;
  message: string;
  code: string;
  discount_pct: number;
  duration_minutes: number;
  audience: OfferAudience;
  location_id: string | null;
  member_ids: string[] | null;
  per_user_limit: number | null;
  max_uses: number | null;
  min_order_amount: number | null;
}

export interface OfferCity {
  id: string;
  location_name: string;
}

export const TIMED_OFFERS_TABLE = gql`
  query TimedOffersTable($query: TableQueryInput) {
    timedOffersTable(query: $query) {
      rows {
        id
        code
        title
        message
        discount_pct
        audience
        sent_at
        expires_at
        is_running
        recipient_count
        delivered_count
        used_count
      }
      total
      page
      page_size
    }
  }
`;

export const OFFER_CITIES = gql`
  query OfferNotificationCities {
    locations {
      id
      location_name
    }
  }
`;

export const SEND_TIMED_OFFER = gql`
  mutation SendTimedOffer($input: SendTimedOfferInput!) {
    sendTimedOffer(input: $input) {
      id
      code
      recipient_count
      delivered_count
    }
  }
`;
