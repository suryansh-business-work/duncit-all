import { z } from 'zod';
import { BRAND_UPI_ID, EMAIL, GSTIN, IFSC, PAN, PHONE_NUMBER_IN, PINCODE, TAN, YEAR_4, toDigits } from '@duncit/regex';

import { PUBLIC_URL_PATTERN } from '../patterns';
import type { Translate } from './translate';

/**
 * A partner's e-commerce brand — the onboarding wizard's form, in the Partner
 * app and the native Brand Studio. (E-commerce brands of the Partner app; the
 * ecomm.duncit.com store is a separate product with its own rules.)
 */

// Lenient form schema — drafts can be partial. The server enforces the
// brand_name / description / contact_email requirements on submit.
export const brandSchema = z.object({
  brand_name: z.string().trim().max(120),
  tagline: z.string().trim().max(160),
  description: z.string().trim().max(4000),
  logo_url: z.string(),
  cover_image_url: z.string(),
  product_categories: z.array(z.string()),
  website_url: z.string().trim().max(300),
  instagram_url: z.string().trim().max(300),
  contact_person: z.string().trim().max(120),
  contact_email: z
    .string()
    .trim()
    .refine((v) => v === '' || EMAIL.test(v), 'Enter a valid email'),
  contact_phone: z.string().trim().max(20),
  registered_business_name: z.string().trim().max(200),
  gstin: z.string().trim().max(20),
  pan: z.string().trim().max(20),
  // Optional on purpose: a client that does not ask the server for the TAN must
  // not send one back, or saving there would wipe the stored value.
  tan: z.string().trim().max(20).optional(),
  established_year: z.string().trim().max(4),
  address_line1: z.string().trim().max(300),
  city: z.string().trim().max(120),
  state: z.string().trim().max(120),
  postal_code: z.string().trim().max(20),
  country: z.string().trim().max(120),
  account_holder_name: z.string().trim().max(120),
  account_number: z.string().trim().max(40),
  ifsc_code: z.string().trim().max(20),
  upi_id: z.string().trim().max(80),
  documents: z.array(z.object({ type: z.string(), url: z.string() })),
});

export type BrandFormValues = z.infer<typeof brandSchema>;

/** A blank value passes — drafts are partial; a value that IS there must be well-formed. */
const whenFilled = (pattern: RegExp, message: string) =>
  z.string().trim().refine((value) => value === '' || pattern.test(value), message);

/** ShipRocket refuses a street line shorter than this — the same floor a warehouse address has. */
const MIN_STREET_LENGTH = 10;

/** A description shorter than this tells a buyer nothing. */
const MIN_DESCRIPTION_LENGTH = 20;

/**
 * The wizard's schema: `brandSchema` with proper formats wherever a value is
 * present, so a typo is caught on its own step rather than by the server at
 * submit. The address and the phone are held to what ShipRocket accepts — a
 * street line of ten characters, a six-digit PIN, a ten-digit mobile — because
 * the courier is handed these same details.
 */
export const makeBrandSchema = (t: Translate) =>
  brandSchema.extend({
    description: z
      .string()
      .trim()
      .max(4000)
      .refine(
        (value) => value === '' || value.length >= MIN_DESCRIPTION_LENGTH,
        t('partners.brandWizard.validation.descriptionMin'),
      ),
    website_url: whenFilled(PUBLIC_URL_PATTERN, t('partners.brandWizard.validation.url')),
    instagram_url: whenFilled(PUBLIC_URL_PATTERN, t('partners.brandWizard.validation.url')),
    contact_email: whenFilled(EMAIL, t('partners.brandWizard.validation.email')),
    contact_phone: z
      .string()
      .trim()
      .refine(
        (value) => value === '' || PHONE_NUMBER_IN.test(toDigits(value).slice(-10)),
        t('partners.brandWizard.validation.phone'),
      ),
    gstin: whenFilled(GSTIN, t('partners.brandWizard.validation.gstin')),
    pan: whenFilled(PAN, t('partners.brandWizard.validation.pan')),
    // The server stores it upper-cased, so a lower-case entry is the same TAN.
    tan: z
      .string()
      .trim()
      .refine((value) => value === '' || TAN.test(value.toUpperCase()), t('partners.brandWizard.validation.tan'))
      .optional(),
    established_year: whenFilled(YEAR_4, t('partners.brandWizard.validation.establishedYear')),
    address_line1: z
      .string()
      .trim()
      .max(300)
      .refine(
        (value) => value === '' || value.length >= MIN_STREET_LENGTH,
        t('partners.brandWizard.validation.addressMin'),
      ),
    postal_code: whenFilled(PINCODE, t('partners.brandWizard.validation.pincode')),
    ifsc_code: whenFilled(IFSC, t('partners.brandWizard.validation.ifsc')),
    upi_id: whenFilled(BRAND_UPI_ID, t('partners.brandWizard.validation.upi')),
  });

export const blankBrand: BrandFormValues = {
  brand_name: '',
  tagline: '',
  description: '',
  logo_url: '',
  cover_image_url: '',
  product_categories: [],
  website_url: '',
  instagram_url: '',
  contact_person: '',
  contact_email: '',
  contact_phone: '',
  registered_business_name: '',
  gstin: '',
  pan: '',
  established_year: '',
  address_line1: '',
  city: '',
  state: '',
  postal_code: '',
  country: 'India',
  account_holder_name: '',
  account_number: '',
  ifsc_code: '',
  upi_id: '',
  documents: [],
};

/** A saved brand as the server sends it — any text part may be missing. */
export type BrandSource = {
  [K in Exclude<keyof BrandFormValues, 'established_year' | 'product_categories' | 'documents'>]?: string | null;
} & {
  established_year?: number | null;
  product_categories?: readonly string[] | null;
  documents?: readonly { type: string; url: string }[] | null;
};

const TEXT_FIELDS = Object.keys(blankBrand).filter(
  (key) => typeof blankBrand[key as keyof BrandFormValues] === 'string' && key !== 'established_year',
) as (keyof BrandSource & keyof BrandFormValues)[];

/** The form's starting values: the saved brand, or a blank one whose contact email is the account's. */
export function toBrandFormValues(brand: BrandSource | null | undefined, accountEmail: string): BrandFormValues {
  if (!brand) return { ...blankBrand, contact_email: accountEmail || '' };
  const values: BrandFormValues = { ...blankBrand };
  for (const key of TEXT_FIELDS) {
    const value = brand[key];
    if (typeof value === 'string' && value !== '') Object.assign(values, { [key]: value });
  }
  return {
    ...values,
    contact_email: brand.contact_email || accountEmail || '',
    country: brand.country || 'India',
    established_year: brand.established_year ? String(brand.established_year) : '',
    product_categories: [...(brand.product_categories ?? [])],
    documents: (brand.documents ?? []).map((d) => ({ type: d.type, url: d.url })),
    // Carried only when the server sent it (see the schema's note on `tan`).
    ...(typeof brand.tan === 'string' ? { tan: brand.tan } : {}),
  };
}

/** The save input: the year as a number (or none) and only the documents that carry a file. */
export function toBrandSaveInput(values: BrandFormValues) {
  const year = values.established_year ? Number(values.established_year) : null;
  return {
    ...values,
    established_year: Number.isFinite(year) ? year : null,
    documents: values.documents.filter((d) => d.url),
  };
}
