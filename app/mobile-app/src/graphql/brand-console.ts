import { gql } from '@/generated/graphql';

/**
 * A brand's Analytics and Logs tabs: the same `brandAnalytics` and
 * `entityChangeLogsTable` (entity BRAND) the Partner app's BrandAnalyticsPanel
 * and BrandLogsPanel read.
 */

/** A brand's sales over a window. Cancelled, failed and RTO orders are excluded server-side. */
export const BrandAnalyticsDocument = gql(`
  query MobileBrandAnalytics($brandId: ID!, $days: Int) {
    brandAnalytics(brand_doc_id: $brandId, days: $days) {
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
`);

/** One brand's change history, one row per changed field, through the shared table engine. */
export const BrandChangeLogsDocument = gql(`
  query MobileBrandChangeLogs($entityId: ID!, $query: TableQueryInput) {
    entityChangeLogsTable(entity_type: BRAND, entity_id: $entityId, query: $query) {
      total
      page_size
      rows {
        id
        field
        field_label
        old_value
        new_value
        action
        actor_type
        actor_name
        source
        created_at
      }
    }
  }
`);
