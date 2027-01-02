import { gql } from '@apollo/client';
import type { Category, GstSetup, GstSetupInput } from '@duncit/gql-types';

const GST_SETUP_FIELDS = gql`
  fragment GstSetupFields on GstSetup {
    legal_name
    gstin
    tan
    address
    registered
    types {
      type
      enabled
      rate
      applied
    }
    event_rates {
      category_id
      label
      code
      rate
    }
    shop_rates {
      category_id
      label
      code
      rate
    }
    valid_slabs
    specified_premises {
      tariff_threshold
      restaurant_rate
    }
    shop_needs_tax_ids
    shop_open
    commission_sac
    commission_gst_on_top
    updated_at
  }
`;

/** Finance › GST & tax. */
export const GST_SETUP = gql`
  query GstSetup {
    gstSetup {
      ...GstSetupFields
    }
  }
  ${GST_SETUP_FIELDS}
`;

export const UPDATE_GST_SETUP = gql`
  mutation UpdateGstSetup($input: GstSetupInput!) {
    updateGstSetup(input: $input) {
      ...GstSetupFields
    }
  }
  ${GST_SETUP_FIELDS}
`;

/** The categories an event rate can be set for (a club's super category or category). */
export const GST_EVENT_CATEGORIES = gql`
  query GstEventCategories {
    categories {
      id
      name
      level
    }
  }
`;

export type GstSetupRow = Omit<GstSetup, '__typename'>;
export type GstSetupData = { gstSetup: GstSetupRow };
export type UpdateGstSetupData = { updateGstSetup: GstSetupRow };
export type UpdateGstSetupVars = { input: GstSetupInput };
export type GstEventCategoriesData = { categories: Pick<Category, 'id' | 'name' | 'level'>[] };
