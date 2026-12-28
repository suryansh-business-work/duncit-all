import { gql, type TypedDocumentNode } from '@apollo/client';
import type { BrandAnalyticsFigures, BrandLogSource } from '@duncit/utils';
import type { DeskPage, DeskTableQuery } from '../brand-studio-shared/useDeskTable';

/** A brand's Analytics and Logs tabs: what the Partner app's panels read. Native twin: graphql/brand-console. */
export interface BrandAnalyticsAnswer extends BrandAnalyticsFigures {
  since: string;
  top_products: { product_id: string; name: string; units_sold: number; gross_revenue: number; net_earnings: number }[];
}

export const BRAND_ANALYTICS: TypedDocumentNode<{ brandAnalytics: BrandAnalyticsAnswer }, { id: string; days: number }> = gql`
  query MwebBrandAnalytics($id: ID!, $days: Int) {
    brandAnalytics(brand_doc_id: $id, days: $days) {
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

export interface BrandLogRow extends BrandLogSource {
  id: string;
  created_at: string;
}

export const BRAND_CHANGE_LOGS: TypedDocumentNode<
  { entityChangeLogsTable: DeskPage<BrandLogRow> },
  { id: string; query: DeskTableQuery }
> = gql`
  query MwebBrandChangeLogs($id: ID!, $query: TableQueryInput) {
    entityChangeLogsTable(entity_type: BRAND, entity_id: $id, query: $query) {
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
`;
