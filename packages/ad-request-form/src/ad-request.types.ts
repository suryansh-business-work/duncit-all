import type { AdRequestFormValues } from '@duncit/forms/schemas';

/** The request's rules and mutation input, shared with the phone apps. */
export {
  AD_DURATION_FALLBACK,
  blankAdRequestValues,
  buildAdRequestSchema,
  makeAdRequestSchema,
  toSubmitAdRequestInput,
  type AdMediaType,
  type AdPosition,
  type AdRequestFormValues,
  type SubmitAdRequestInput,
} from '@duncit/forms/schemas';

export interface AdRequestFormProps {
  initialValues: AdRequestFormValues;
  busy: boolean;
  errorMessage?: string | null;
  onValuesChange: (values: AdRequestFormValues) => void;
  onSubmit: (values: AdRequestFormValues) => Promise<void> | void;
  /** Optional override for the submit button label (e.g. "Submit Product Ad"). */
  submitLabel?: string;
  /**
   * The booking window Marketing set. Defaults to 1–30 for the moment before
   * the pricing query lands; the slider, its labels and the schema all read it,
   * so what the form offers is what the server will accept.
   */
  durationWindow?: { min: number; max: number };
  /** Fold the two optional fields into expandable rows (the member apps' phone layout). */
  foldOptional?: boolean;
}
