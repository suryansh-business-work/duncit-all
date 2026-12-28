import { z } from 'zod';
import {
  BRAND_WIZARD_STEPS,
  brandShippingReady,
  type BrandStepState,
  type BrandWizardFacts,
  type BrandWizardStepKey,
} from '@duncit/utils';
import type { BrandFormValues } from './brand';
import type { Translate } from './translate';

/**
 * The brand onboarding wizard's steps, as the Partner app, mWeb and the native
 * Brand Studio all walk them: what each step validates, what is still wrong on
 * it, what Review shows, and how the consent is signed.
 */

/** The form fields each step owns — what "Next" validates before moving on. */
export const BRAND_STEP_FIELDS: Record<BrandWizardStepKey, (keyof BrandFormValues)[]> = {
  details: [
    'brand_name',
    'tagline',
    'description',
    'website_url',
    'instagram_url',
    'contact_person',
    'contact_email',
    'contact_phone',
  ],
  business: ['registered_business_name', 'gstin', 'pan', 'established_year'],
  address: ['address_line1', 'city', 'state', 'postal_code', 'country'],
  payout: ['account_holder_name', 'account_number', 'ifsc_code', 'upi_id'],
  categories: ['product_categories'],
  media: ['logo_url', 'cover_image_url'],
  documents: ['documents'],
  integration: [],
  review: [],
  consent: [],
};

/** The form library's errors, as far as these rules read them. */
export type BrandFormErrors = Partial<Record<keyof BrandFormValues, { message?: unknown }>>;

/** What is wrong on each step, as the messages its heading lists. */
export type BrandStepProblems = Record<BrandWizardStepKey, string[]>;

/** A field's validation message, when the form holds one for it. */
const messageOf = (errors: BrandFormErrors, field: keyof BrandFormValues): string | null => {
  const message = errors[field]?.message;
  return typeof message === 'string' && message !== '' ? message : null;
};

/**
 * Every step's problems: the validation message of each of its own fields, in
 * field order and without repeats, and — for a required step the partner has
 * already moved past while it is still incomplete — the line saying something
 * it needs is missing. A step that is open, or not reached yet, is not nagged
 * about what has simply not been typed.
 */
export function brandStepProblems(
  errors: BrandFormErrors,
  states: readonly BrandStepState[],
  activeStep: number,
  missing: string,
): BrandStepProblems {
  const of = (key: BrandWizardStepKey): string[] => {
    const fields = BRAND_STEP_FIELDS[key];
    const messages = fields.map((field) => messageOf(errors, field)).filter((message) => message !== null);
    const index = BRAND_WIZARD_STEPS.findIndex((step) => step.key === key);
    const state = states[index];
    const skipped = index < activeStep && state?.required === true && !state.complete && fields.length > 0;
    return [...new Set(skipped ? [...messages, missing] : messages)];
  };
  return {
    details: of('details'),
    business: of('business'),
    address: of('address'),
    payout: of('payout'),
    categories: of('categories'),
    media: of('media'),
    documents: of('documents'),
    integration: of('integration'),
    review: of('review'),
    consent: of('consent'),
  };
}

/** Literal keys, one per step — the localization gate greps for `t('…')` calls. */
export const brandStepLabels = (t: Translate): Record<BrandWizardStepKey, string> => ({
  details: t('partners.brandWizard.step.details'),
  business: t('partners.brandWizard.step.business'),
  address: t('partners.brandWizard.step.address'),
  payout: t('partners.brandWizard.step.payout'),
  categories: t('partners.brandWizard.step.categories'),
  media: t('partners.brandWizard.step.media'),
  documents: t('partners.brandWizard.step.documents'),
  integration: t('partners.brandWizard.step.integration'),
  review: t('partners.brandWizard.step.review'),
  consent: t('partners.brandWizard.step.consent'),
});

/** Whether each of the brand's two accounts is connected. */
export interface BrandIntegrationsSource {
  shiprocket: { connected: boolean };
  razorpay: { connected: boolean };
}

export interface BrandConsentSource {
  accepted: boolean;
  /** Signed against the wording in force now. */
  current: boolean;
  /** False until Legal has published the policy. */
  available: boolean;
}

/** The facts only the server knows — what the wizard cannot judge from the form. */
export interface BrandServerFacts {
  shipping_mode?: string | null;
  integrations?: BrandIntegrationsSource;
  consent?: BrandConsentSource;
}

/** Signed against the current wording, or nothing to sign yet because Legal has not published one. */
export const brandConsentSigned = (consent: BrandConsentSource | undefined): boolean => {
  if (!consent) return false;
  return consent.available === false || (consent.accepted && consent.current);
};

/** Live form values + server facts, in the shape `@duncit/utils` judges a step on. */
export const toBrandWizardFacts = (values: BrandFormValues, server: BrandServerFacts): BrandWizardFacts => ({
  ...values,
  shipping_mode: server.shipping_mode ?? null,
  shiprocket_connected: server.integrations?.shiprocket.connected ?? false,
  razorpay_connected: server.integrations?.razorpay.connected ?? false,
  consent_signed: brandConsentSigned(server.consent),
});

/** The Integration step's verdict: Razorpay connected, and shipping settled (the Duncit courier, or ShipRocket connected). */
export const brandAccountsReady = (
  shippingMode: string | null | undefined,
  integrations: BrandIntegrationsSource | undefined,
): boolean =>
  integrations !== undefined &&
  integrations.razorpay.connected &&
  brandShippingReady(shippingMode, integrations.shiprocket.connected);

export interface BrandReviewRow {
  label: string;
  value: string;
}

export interface BrandReviewSection {
  key: BrandWizardStepKey;
  rows: BrandReviewRow[];
}

/** The last four digits are enough to recognise an account; the rest stays off the screen. */
const maskAccount = (value: string) => (value.length > 4 ? `••••${value.slice(-4)}` : value);

/** Every form-backed step as label/value rows, in the order the wizard asked for them. */
export const brandReviewSections = (t: Translate, values: BrandFormValues): BrandReviewSection[] => [
  {
    key: 'details',
    rows: [
      { label: t('partners.ecommBrandPage.brandName'), value: values.brand_name },
      { label: t('partners.ecommBrandPage.tagline'), value: values.tagline },
      { label: t('shell.common.description'), value: values.description },
      { label: t('partners.ecommBrandPage.website'), value: values.website_url },
      { label: t('partners.ecommBrandPage.instagram'), value: values.instagram_url },
      { label: t('partners.ecommBrandPage.contactPerson'), value: values.contact_person },
      { label: t('partners.ecommBrandPage.contactEmail'), value: values.contact_email },
      { label: t('partners.ecommBrandPage.contactPhone'), value: values.contact_phone },
    ],
  },
  {
    key: 'business',
    rows: [
      { label: t('partners.ecommBrandPage.registeredBusinessName'), value: values.registered_business_name },
      { label: 'GSTIN', value: values.gstin },
      { label: 'PAN', value: values.pan },
      { label: t('partners.ecommBrandPage.establishedYear'), value: values.established_year },
    ],
  },
  {
    key: 'address',
    rows: [
      { label: t('partners.common.addressLine1'), value: values.address_line1 },
      { label: t('partners.common.city'), value: values.city },
      { label: t('partners.ecommBrandPage.state'), value: values.state },
      { label: t('partners.ecommBrandPage.postalCode'), value: values.postal_code },
      { label: t('partners.ecommBrandPage.country'), value: values.country },
    ],
  },
  {
    key: 'payout',
    rows: [
      { label: t('partners.common.accountHolderName'), value: values.account_holder_name },
      { label: t('partners.common.accountNumber'), value: maskAccount(values.account_number) },
      { label: t('partners.common.ifscCode'), value: values.ifsc_code },
      { label: t('partners.common.upiId'), value: values.upi_id },
    ],
  },
  {
    key: 'categories',
    rows: [{ label: t('partners.ecommBrandPage.productCategories'), value: values.product_categories.join(', ') }],
  },
  {
    key: 'media',
    rows: [
      { label: t('partners.ecommBrandPage.logo'), value: values.logo_url ? t('shell.common.yes') : '' },
      { label: t('partners.ecommBrandPage.coverImage'), value: values.cover_image_url ? t('shell.common.yes') : '' },
    ],
  },
  {
    key: 'documents',
    rows: [{ label: t('shell.nav.documents'), value: values.documents.map((doc) => doc.type).join(', ') }],
  },
];

export interface BrandConsentSignValues {
  accepted: boolean;
  signed_name: string;
}

/** Signing the Brand Consent: the box ticked and the signer's own name typed. */
export const makeBrandConsentSchema = (t: Translate) => {
  const required = t('partners.brandWizard.validation.required');
  return z.object({
    accepted: z.boolean().refine((value) => value, required),
    signed_name: z.string().trim().min(2, required).max(120),
  });
};
