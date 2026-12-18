import { gql, type TypedDocumentNode } from '@apollo/client';
import type {
  MutationChooseVenuePlanArgs,
  MutationConfirmVenuePlanPurchaseArgs,
  MutationRecordVenuePlanPaymentArgs,
  MutationStartVenuePlanPurchaseArgs,
  MutationUpdateVenuePlanPriceArgs,
  QueryVenuePlanPurchasesArgs,
  QueryVenuePlanQuoteArgs,
  QueryVenuePlanStatusArgs,
  QueryVenuePlanUsageArgs,
  VenuePlan,
  VenuePlanAiArea,
  VenuePlanCheckout,
  VenuePlanOwnerAi,
  VenuePlanPurchase,
  VenuePlanQuote,
  VenuePlanStatus,
  VenuePlanUsage,
} from '@duncit/gql-types';

/** A venue's plan, its bill and its payments: the operations every web surface sends. */

export type PlanOffer = Pick<VenuePlan, 'plan' | 'annual_price_paise' | 'gst_pct' | 'live_features' | 'on_sale'>;
export type PlanStatus = Pick<
  VenuePlanStatus,
  'venue_id' | 'plan' | 'status' | 'features' | 'starts_at' | 'ends_at' | 'days_left' | 'last_plan' | 'requested_plan' | 'payment_pending'
>;
export type PlanQuote = Pick<VenuePlanQuote, 'plan' | 'move' | 'price_paise' | 'credit_paise' | 'gst_pct' | 'gst_paise' | 'total_paise'>;
export type PlanPayment = Pick<
  VenuePlanPurchase,
  'id' | 'plan' | 'total_paise' | 'method' | 'status' | 'reference' | 'note' | 'paid_at' | 'starts_at' | 'ends_at' | 'created_at'
>;
export type PlanCheckout = Pick<VenuePlanCheckout, 'razorpay_key_id' | 'razorpay_order_id' | 'amount_paise' | 'currency'> & {
  purchase: Pick<VenuePlanPurchase, 'id' | 'status'>;
};
export type PlanUsage = Omit<VenuePlanUsage, '__typename' | 'owner_ai' | 'venue_id' | 'from' | 'to'> & {
  owner_ai: Pick<VenuePlanOwnerAi, 'calls' | 'tokens' | 'cost_usd'> & {
    by_area: Pick<VenuePlanAiArea, 'area' | 'calls' | 'cost_usd'>[];
  };
};

const STATUS_FIELDS = `
  venue_id
  plan
  status
  features
  starts_at
  ends_at
  days_left
  last_plan
  requested_plan
  payment_pending
`;

export const VENUE_PLAN_LIST: TypedDocumentNode<{ venuePlans: PlanOffer[] }> = gql`
  query VenuePlanList {
    venuePlans {
      plan
      annual_price_paise
      gst_pct
      live_features
      on_sale
    }
  }
`;

export const VENUE_PLAN_STATUS: TypedDocumentNode<{ venuePlanStatus: PlanStatus }, QueryVenuePlanStatusArgs> = gql`
  query VenuePlanStatus($venue_id: ID!) {
    venuePlanStatus(venue_id: $venue_id) {
      ${STATUS_FIELDS}
    }
  }
`;

export const VENUE_PLAN_QUOTE: TypedDocumentNode<{ venuePlanQuote: PlanQuote }, QueryVenuePlanQuoteArgs> = gql`
  query VenuePlanQuote($input: VenuePlanPurchaseInput!) {
    venuePlanQuote(input: $input) {
      plan
      move
      price_paise
      credit_paise
      gst_pct
      gst_paise
      total_paise
    }
  }
`;

export const VENUE_PLAN_PAYMENTS: TypedDocumentNode<{ venuePlanPurchases: PlanPayment[] }, QueryVenuePlanPurchasesArgs> = gql`
  query VenuePlanPayments($venue_id: ID!) {
    venuePlanPurchases(venue_id: $venue_id) {
      id
      plan
      total_paise
      method
      status
      reference
      note
      paid_at
      starts_at
      ends_at
      created_at
    }
  }
`;

export const START_VENUE_PLAN: TypedDocumentNode<{ startVenuePlanPurchase: PlanCheckout }, MutationStartVenuePlanPurchaseArgs> = gql`
  mutation StartVenuePlanPurchase($input: VenuePlanPurchaseInput!) {
    startVenuePlanPurchase(input: $input) {
      purchase {
        id
        status
      }
      razorpay_key_id
      razorpay_order_id
      amount_paise
      currency
    }
  }
`;

export const CONFIRM_VENUE_PLAN: TypedDocumentNode<
  { confirmVenuePlanPurchase: Pick<VenuePlanPurchase, 'id' | 'status'> },
  MutationConfirmVenuePlanPurchaseArgs
> = gql`
  mutation ConfirmVenuePlanPurchase($input: VenuePlanConfirmInput!) {
    confirmVenuePlanPurchase(input: $input) {
      id
      status
    }
  }
`;

export const CHOOSE_VENUE_PLAN: TypedDocumentNode<{ chooseVenuePlan: PlanStatus }, MutationChooseVenuePlanArgs> = gql`
  mutation ChooseVenuePlan($input: VenuePlanPurchaseInput!) {
    chooseVenuePlan(input: $input) {
      ${STATUS_FIELDS}
    }
  }
`;

export const RECORD_VENUE_PLAN_PAYMENT: TypedDocumentNode<
  { recordVenuePlanPayment: Pick<VenuePlanPurchase, 'id' | 'status'> },
  MutationRecordVenuePlanPaymentArgs
> = gql`
  mutation RecordVenuePlanPayment($input: VenuePlanPaymentInput!) {
    recordVenuePlanPayment(input: $input) {
      id
      status
    }
  }
`;

export const UPDATE_VENUE_PLAN_PRICE: TypedDocumentNode<
  { updateVenuePlanPrice: PlanOffer[] },
  MutationUpdateVenuePlanPriceArgs
> = gql`
  mutation UpdateVenuePlanPrice($input: VenuePlanPriceInput!) {
    updateVenuePlanPrice(input: $input) {
      plan
      annual_price_paise
      gst_pct
      live_features
      on_sale
    }
  }
`;

export const VENUE_PLAN_USAGE: TypedDocumentNode<{ venuePlanUsage: PlanUsage }, QueryVenuePlanUsageArgs> = gql`
  query VenuePlanUsage($venue_id: ID!, $from: String!, $to: String!) {
    venuePlanUsage(venue_id: $venue_id, from: $from, to: $to) {
      pos_bills
      pos_sales_paise
      qr_orders
      qr_sales_paise
      tables
      staff_tasks
      devices
      cameras
      visitors_in
      visitors_out
      camera_ai_cost_usd
      owner_ai {
        calls
        tokens
        cost_usd
        by_area {
          area
          calls
          cost_usd
        }
      }
    }
  }
`;
