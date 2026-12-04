import { gql, type TypedDocumentNode } from '@apollo/client';
import type { ClubWhatsappOverview, ClubWhatsappOverviewRow, WhatsappCommunication } from '@duncit/gql-types';

/** The Agents console's operations: the club WhatsApp automation at a glance and its message log. */

export type Overview = ClubWhatsappOverview;
export type OverviewRow = ClubWhatsappOverviewRow;
export type MessageRow = Pick<WhatsappCommunication, 'id' | 'provider' | 'destination_name' | 'destination' | 'text' | 'trigger' | 'initiated_by_name' | 'status' | 'error' | 'created_at'>;

export const CLUB_WHATSAPP_OVERVIEW: TypedDocumentNode<{ clubWhatsappOverview: Overview }, Record<string, never>> = gql`
  query AgentsClubWhatsappOverview {
    clubWhatsappOverview {
      global_paused
      global_reason
      clubs_enabled
      clubs_paused
      groups
      pending
      failed
      suppressed
      sent_24h
      failed_24h
      rows { club_id club_slug club_name enabled paused groups pending failed suppressed sent_24h failed_24h last_sent_at }
    }
  }
`;

export const AGENTS_WHATSAPP_MESSAGES = gql`
  query AgentsWhatsappMessages($query: TableQueryInput) {
    whatsappCommunicationsTable(query: $query) {
      rows { id provider destination_name destination text trigger initiated_by_name status error created_at }
      total
      page
      page_size
    }
  }
`;
