import { PricingInclusionForm } from '@duncit/availability-calendar';
import {
  pricingInclusionFormValues,
  pricingInclusionInput,
  type PricingInclusionLevel,
  type VenuePricingInclusion,
  type VenuePricingInclusionDefaults,
} from '@duncit/utils';
import { defineDemo } from '../../types';

interface PricingInclusionMock {
  /** Whose switches these are: Finance's DEFAULT, a VENUE's own or a HOST's own. */
  level: PricingInclusionLevel;
  /** What the level stores: true = inside the price, false = on top, null = follow the level above. */
  own: VenuePricingInclusion | null;
  /** Finance's defaults — what following means today. */
  inherited: VenuePricingInclusionDefaults;
  /** Read-only: the switches show, Save is gone. */
  disabled: boolean;
}

/** The venue-offer pricing switches as the Venues console edits them, and what Save would send. */
export const pricingInclusionDemo = defineDemo<PricingInclusionMock>({
  id: 'pricing-inclusion',
  title: 'Venue offer pricing: is the venue’s GST and Duncit’s commission inside the offered price?',
  note:
    "The venue follows Finance's default for GST (the switch shows that default and cannot move) and sets its own commission position. Set level to HOST and the follow box names the venue's setting; set it to DEFAULT and the boxes disappear — Finance's switches follow nothing. Flip inherited.gst_inclusive to false and the followed GST switch reads \"on top\". Save sends a followed switch as null.",
  mock: {
    level: 'VENUE',
    own: { venue_gst_inclusive: null, venue_commission_inclusive: false },
    inherited: { gst_inclusive: true, commission_inclusive: true },
    disabled: false,
  },
  render: (mock) => (
    <PricingInclusionForm
      level={mock.level}
      own={mock.own}
      inherited={mock.inherited}
      disabled={mock.disabled}
      idPrefix="demo-pricing-inclusion"
      onSave={() => Promise.resolve()}
    />
  ),
  compute: (mock) => {
    const values = pricingInclusionFormValues(mock.own, mock.inherited, mock.level);
    return {
      'pricingInclusionFormValues(own, inherited, level)': values,
      'pricingInclusionInput(values, level) — what Save sends untouched': pricingInclusionInput(values, mock.level),
    };
  },
});
