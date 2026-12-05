import { gql, type TypedDocumentNode } from '@apollo/client';
import type { WhatsappObservedRate, WhatsappRates, WhatsappWallet } from '@duncit/gql-types';

/**
 * The AiSensy wallet, its number's tier and what AiSensy really billed per
 * message. One set of reads for every console that shows them (Marketing's
 * Campaign Settings, Communications' WhatsApp › AiSensy); the server decides
 * who may read them.
 */

/** The fields AISENSY_WALLET asks for. */
export type AisensyWallet = Pick<
  WhatsappWallet,
  | 'configured'
  | 'balance'
  | 'currency'
  | 'tier'
  | 'daily_limit'
  | 'daily_limit_state'
  | 'quality'
  | 'status'
  | 'plan'
  | 'plan_renews_on'
  | 'active_users'
  | 'active_users_quota'
  | 'number'
  | 'name'
  | 'low'
  | 'low_at'
  | 'checked_at'
  | 'error'
>;
export type ObservedRate = Pick<WhatsappObservedRate, 'category' | 'messages' | 'spent' | 'per_message'>;
/** What is saved for each kind of message: the symbol and what a bill is held against. */
export type SavedRates = Pick<WhatsappRates, 'currency_symbol' | 'marketing_per_msg' | 'utility_per_msg' | 'authentication_per_msg' | 'service_per_msg' | 'platform_fee_per_msg'>;

/** fresh reads it from AiSensy again, instead of the last minute's answer. */
export const AISENSY_WALLET: TypedDocumentNode<{ whatsappWallet: AisensyWallet }, { fresh: boolean }> = gql`
  query AisensyWallet($fresh: Boolean) {
    whatsappWallet(fresh: $fresh) {
      configured
      balance
      currency
      tier
      daily_limit
      daily_limit_state
      quality
      status
      plan
      plan_renews_on
      active_users
      active_users_quota
      number
      name
      low
      low_at
      checked_at
      error
    }
  }
`;

export const AISENSY_SAVED_RATES: TypedDocumentNode<{ whatsappRates: SavedRates }, Record<string, never>> = gql`
  query AisensySavedRates {
    whatsappRates {
      currency_symbol
      marketing_per_msg
      utility_per_msg
      authentication_per_msg
      service_per_msg
      platform_fee_per_msg
    }
  }
`;

/** Asks AiSensy for every campaign sent lately, so it takes a while. */
export const AISENSY_OBSERVED_RATES: TypedDocumentNode<{ whatsappObservedRates: ObservedRate[] }, { days: number }> = gql`
  query AisensyObservedRates($days: Int) {
    whatsappObservedRates(days: $days) {
      category
      messages
      spent
      per_message
    }
  }
`;
