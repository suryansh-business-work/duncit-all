import { gql, type TypedDocumentNode } from '@apollo/client';
import type { BrandAnalyticsPoint, BrandAnalyticsWindow } from '@duncit/utils';

/** A brand's sales over a window. Cancelled, failed and RTO orders are excluded server-side. */
export const BRAND_ANALYTICS: TypedDocumentNode<BrandAnalyticsData, BrandAnalyticsVars> = gql`
  query BrandAnalytics($brand_doc_id: ID!, $days: Int) {
    brandAnalytics(brand_doc_id: $brand_doc_id, days: $days) {
      days
      since
      orders
      units_sold
      gross_revenue
      net_earnings
      average_order_value
      product_views
      product_clicks
      total_products
      live_products
      trend {
        date
        orders
        gross_revenue
      }
      top_products {
        product_id
        name
        units_sold
        gross_revenue
        net_earnings
      }
    }
  }
`;

// The windows and the trend maths are shared with the native Brand Studio.
export {
  BRAND_ANALYTICS_WINDOWS,
  DEFAULT_BRAND_ANALYTICS_WINDOW,
  trendBarPercents,
  trendPeak,
  type BrandAnalyticsPoint,
  type BrandAnalyticsWindow,
} from '@duncit/utils';
export interface BrandTopProduct {
  product_id: string;
  name: string;
  units_sold: number;
  gross_revenue: number;
  net_earnings: number;
}

export interface BrandAnalytics {
  days: number;
  /** ISO timestamp the window starts at. */
  since: string;
  orders: number;
  units_sold: number;
  gross_revenue: number;
  net_earnings: number;
  average_order_value: number;
  product_views: number;
  product_clicks: number;
  total_products: number;
  live_products: number;
  trend: BrandAnalyticsPoint[];
  top_products: BrandTopProduct[];
}

export interface BrandAnalyticsData {
  brandAnalytics: BrandAnalytics;
}

export interface BrandAnalyticsVars {
  brand_doc_id: string;
  days: BrandAnalyticsWindow;
}
