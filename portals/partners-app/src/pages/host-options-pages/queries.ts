import { gql } from '@apollo/client';
import type { HostPayoutBreakdown } from '@duncit/utils';

/** Every completion payout the host has earned, with the breakdown frozen when it was raised. */
export const PARTNER_HOST_PAYOUTS = gql`
  query PartnerHostPayouts {
    myHostPayouts {
      id
      pod_title
      status
      amount_requested
      approved_amount
      breakdown {
        version
        share_amount
        commission_pct
        commission_amount
        venue_bill
        gst_pct
        gst_amount
        duncit_pct
        duncit_amount
        payout_pct
        payout_amount
      }
    }
    publicFinanceSettings {
      currency_symbol
    }
  }
`;

export interface PartnerHostPayout {
  id: string;
  pod_title: string;
  status: string;
  amount_requested: number;
  approved_amount: number | null;
  breakdown: HostPayoutBreakdown | null;
}

export interface PartnerHostPayoutsData {
  myHostPayouts: PartnerHostPayout[];
  publicFinanceSettings: { currency_symbol: string } | null;
}

/** The Super › Category › Sub paths the host is approved to run pods in. */
export const PARTNER_HOST_CATEGORIES = gql`
  query PartnerHostCategories {
    myHost {
      host_categories {
        super_category_name
        category_name
        sub_category_name
      }
    }
  }
`;

export interface PartnerHostCategoriesData {
  myHost: {
    host_categories: { super_category_name: string; category_name: string; sub_category_name: string }[];
  } | null;
}
