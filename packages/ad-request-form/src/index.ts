/**
 * @duncit/ad-request-form — the shared ad-request submit form + estimate card +
 * ads vocabulary, used by the Ads portal (Create Ad) and the Partner portal
 * ("Run ad" on a product row).
 */
export { default as AdRequestForm } from './AdRequestForm';
export { default as EstimateCard } from './EstimateCard';
export { default as AdMediaField } from './AdMediaField';
export { adRequestT, useTranslation, type Translate } from './i18n/useTranslation';
export {
  AD_DURATION_FALLBACK,
  buildAdRequestSchema,
  makeAdRequestSchema,
  blankAdRequestValues,
  toSubmitAdRequestInput,
  type AdRequestFormValues,
  type AdRequestFormProps,
  type SubmitAdRequestInput,
} from './ad-request.types';
export * from './ad-options';
export { default as OptionalFold } from './AdRequestForm/OptionalFold';
