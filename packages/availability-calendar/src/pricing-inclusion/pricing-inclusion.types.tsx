import type {
  PricingInclusionLevel,
  VenuePricingInclusion,
  VenuePricingInclusionDefaults,
} from '@duncit/utils';

/** The standalone venue-offer pricing form: one level's two switches and a Save. */
export interface PricingInclusionFormProps {
  level: PricingInclusionLevel;
  /** This level's stored switches; null / absent fields follow the level above. */
  own: Partial<VenuePricingInclusion> | null | undefined;
  /** What following resolves to today — Finance's defaults. */
  inherited: VenuePricingInclusionDefaults;
  /** Saves the API input; throws to show the error under the form. */
  onSave: (input: VenuePricingInclusion) => Promise<void>;
  saving?: boolean;
  /** Read-only: the switches show, nothing can be saved. */
  disabled?: boolean;
  /** Prefixes every test id. */
  idPrefix: string;
}
