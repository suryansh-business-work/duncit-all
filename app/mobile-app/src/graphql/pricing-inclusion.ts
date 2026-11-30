import { gql } from '@/generated/graphql';

/**
 * Venue-offer pricing switches — does a price offered for a venue already hold
 * the venue's GST and Duncit's commission, or are they added on top? The same
 * operations mWeb and the Partners console send (`@duncit/utils`
 * VENUE_PRICING_INCLUSION_*_SDL, rule 29), written out in full because the
 * mobile codegen reads these templates statically.
 */

/** Finance's defaults — what a switch left to follow resolves to today. */
export const VenuePricingInclusionDefaultsDocument = gql(`
  query MobileVenuePricingInclusionDefaults {
    venuePricingInclusionDefaults {
      gst_inclusive
      commission_inclusive
    }
  }
`);

/** The signed-in host's own switches, with Finance's defaults beside them. */
export const MyVenuePricingInclusionDocument = gql(`
  query MobileMyVenuePricingInclusion {
    myVenuePricingInclusion {
      venue_gst_inclusive
      venue_commission_inclusive
    }
    venuePricingInclusionDefaults {
      gst_inclusive
      commission_inclusive
    }
  }
`);

/** The signed-in host saves their own switches (null = follow the venue's). */
export const SetMyVenuePricingInclusionDocument = gql(`
  mutation MobileSetMyVenuePricingInclusion($input: VenuePricingInclusionInput!) {
    setMyVenuePricingInclusion(input: $input) {
      venue_gst_inclusive
      venue_commission_inclusive
    }
  }
`);

/** A venue's owner saves its switches (null = follow Duncit's default). */
export const SetVenuePricingInclusionDocument = gql(`
  mutation MobileSetVenuePricingInclusion($venue_doc_id: ID!, $input: VenuePricingInclusionInput!) {
    setVenuePricingInclusion(venue_doc_id: $venue_doc_id, input: $input) {
      id
      venue_gst_inclusive
      venue_commission_inclusive
    }
  }
`);
