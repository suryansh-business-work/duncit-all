import { describe, expect, it } from 'vitest';
import { BRAND_WIZARD_STEPS, brandStepStates, type BrandWizardStepKey } from '@duncit/utils';
import { blankBrand, makeBrandSchema, type BrandFormValues } from '../src/schemas/brand';
import {
  brandAccountsReady,
  brandConsentSigned,
  brandReviewSections,
  brandStepLabels,
  brandStepProblems,
  makeBrandConsentSchema,
  toBrandWizardFacts,
  type BrandFormErrors,
} from '../src/schemas/brand-wizard-steps';

const MISSING = 'Required details are missing.';
const indexOf = (key: BrandWizardStepKey) => BRAND_WIZARD_STEPS.findIndex((step) => step.key === key);
const statesOf = (values: Partial<BrandFormValues>) => brandStepStates(toBrandWizardFacts({ ...blankBrand, ...values }, {}));
const error = (message: string) => ({ type: 'custom', message });

describe('brandStepProblems', () => {
  it("lists every message on a step's own fields, in field order, and nothing on the others", () => {
    const errors: BrandFormErrors = {
      postal_code: error('Enter a valid 6-digit PIN code.'),
      address_line1: error('Enter the full address.'),
      contact_phone: error('Enter a valid 10-digit mobile number.'),
    };
    const problems = brandStepProblems(errors, statesOf({}), 0, MISSING);

    expect(problems.address).toEqual(['Enter the full address.', 'Enter a valid 6-digit PIN code.']);
    expect(problems.details).toEqual(['Enter a valid 10-digit mobile number.']);
    expect(problems.business).toEqual([]);
    expect(Object.keys(problems).sort()).toEqual(BRAND_WIZARD_STEPS.map((step) => step.key).sort());
  });

  it('says once what two fields both say', () => {
    const errors: BrandFormErrors = {
      website_url: error('Enter a valid link.'),
      instagram_url: error('Enter a valid link.'),
    };
    expect(brandStepProblems(errors, statesOf({}), 0, MISSING).details).toEqual(['Enter a valid link.']);
  });

  it('marks a required step the partner moved past while it is still incomplete', () => {
    const problems = brandStepProblems({}, statesOf({}), indexOf('address'), MISSING);
    // Details and Business are behind the open step and unfinished.
    expect(problems.details).toEqual([MISSING]);
    expect(problems.business).toEqual([MISSING]);
    // The open step, and the ones not reached yet, are not nagged about what is simply not typed.
    expect(problems.address).toEqual([]);
    expect(problems.categories).toEqual([]);
  });

  it('leaves a finished step, and an optional one, unmarked however far the partner has gone', () => {
    const done = statesOf({ brand_name: 'Chai Point', description: 'Small-batch masala chai kits.', contact_email: 'a@b.in' });
    const problems = brandStepProblems({}, done, BRAND_WIZARD_STEPS.length - 1, MISSING);
    expect(problems.details).toEqual([]);
    // Payout is optional — skipping it is not a problem.
    expect(problems.payout).toEqual([]);
    // Consent has no form fields of its own; its own step explains what it is waiting for.
    expect(problems.consent).toEqual([]);
  });

  it('ignores an error entry that carries no message', () => {
    const errors: BrandFormErrors = { brand_name: { type: 'custom' } };
    expect(brandStepProblems(errors, statesOf({}), 0, MISSING).details).toEqual([]);
  });
});

describe('makeBrandSchema — the address and phone ShipRocket is handed', () => {
  const schema = makeBrandSchema((key) => key);
  const messagesFor = (values: Partial<BrandFormValues>) => {
    const result = schema.safeParse({ ...blankBrand, ...values });
    return result.success ? [] : result.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`);
  };

  it('lets a draft stay blank', () => {
    expect(messagesFor({})).toEqual([]);
  });

  it('accepts a full Indian address and mobile, however the number is written', () => {
    expect(
      messagesFor({ address_line1: '12 MG Road, Indiranagar', postal_code: '560001', contact_phone: '+91 98765 43210' }),
    ).toEqual([]);
  });

  it('refuses a street line under ten characters, and takes exactly ten', () => {
    expect(messagesFor({ address_line1: 'Sector 5' })).toEqual(['address_line1: partners.brandWizard.validation.addressMin']);
    expect(messagesFor({ address_line1: '12 MG Road' })).toEqual([]);
  });

  it('refuses a PIN that is not six digits or starts with zero', () => {
    const pin = 'postal_code: partners.brandWizard.validation.pincode';
    expect(messagesFor({ postal_code: '5600' })).toEqual([pin]);
    expect(messagesFor({ postal_code: '56000A' })).toEqual([pin]);
    expect(messagesFor({ postal_code: '060001' })).toEqual([pin]);
  });

  it('refuses a phone that is not a ten-digit Indian mobile', () => {
    const phone = 'contact_phone: partners.brandWizard.validation.phone';
    expect(messagesFor({ contact_phone: '98765' })).toEqual([phone]);
    expect(messagesFor({ contact_phone: '1234567890' })).toEqual([phone]);
  });
});

const t = (key: string) => key;

describe('the consent and the connected accounts', () => {
  it('needs the current wording signed, once Legal has published one', () => {
    expect(brandConsentSigned(undefined)).toBe(false);
    expect(brandConsentSigned({ available: false, accepted: false, current: false })).toBe(true);
    expect(brandConsentSigned({ available: true, accepted: true, current: false })).toBe(false);
    expect(brandConsentSigned({ available: true, accepted: false, current: true })).toBe(false);
    expect(brandConsentSigned({ available: true, accepted: true, current: true })).toBe(true);
  });

  it('always needs Razorpay, and ShipRocket only when the brand ships by itself', () => {
    const accounts = (shiprocket: boolean, razorpay: boolean) => ({ shiprocket: { connected: shiprocket }, razorpay: { connected: razorpay } });
    expect(brandAccountsReady('OWN_SHIPROCKET', undefined)).toBe(false);
    expect(brandAccountsReady('OWN_SHIPROCKET', accounts(true, false))).toBe(false);
    expect(brandAccountsReady('OWN_SHIPROCKET', accounts(false, true))).toBe(false);
    expect(brandAccountsReady('OWN_SHIPROCKET', accounts(true, true))).toBe(true);
    expect(brandAccountsReady('DUNCIT_COURIER', accounts(false, true))).toBe(true);
  });

  it('signs with the box ticked and a real name', () => {
    const schema = makeBrandConsentSchema(t);
    expect(schema.safeParse({ accepted: true, signed_name: ' Asha Rao ' }).data).toEqual({ accepted: true, signed_name: 'Asha Rao' });
    const refused = schema.safeParse({ accepted: false, signed_name: 'A' });
    expect(refused.error?.issues.map((issue) => [issue.path[0], issue.message])).toEqual([
      ['accepted', 'partners.brandWizard.validation.required'],
      ['signed_name', 'partners.brandWizard.validation.required'],
    ]);
  });
});

describe('what Review shows', () => {
  const valueOf = (key: string, label: string, values: BrandFormValues) =>
    brandReviewSections(t, values).find((section) => section.key === key)?.rows.find((row) => row.label === label)?.value;

  it('names every step it lists', () => {
    const labels = brandStepLabels(t);
    for (const section of brandReviewSections(t, blankBrand)) expect(labels[section.key]).toBe(`partners.brandWizard.step.${section.key}`);
  });

  it('keeps all but the last four digits of the account off the screen', () => {
    const label = 'partners.common.accountNumber';
    expect(valueOf('payout', label, { ...blankBrand, account_number: '001234567890' })).toBe('••••7890');
    expect(valueOf('payout', label, { ...blankBrand, account_number: '123' })).toBe('123');
  });

  it('says Yes for a logo and a cover that are set, and nothing for ones that are not', () => {
    expect(valueOf('media', 'partners.ecommBrandPage.logo', blankBrand)).toBe('');
    const media = { ...blankBrand, logo_url: 'https://cdn.example.com/l.png', cover_image_url: 'https://cdn.example.com/c.png' };
    expect(valueOf('media', 'partners.ecommBrandPage.logo', media)).toBe('shell.common.yes');
    expect(valueOf('media', 'partners.ecommBrandPage.coverImage', media)).toBe('shell.common.yes');
  });
});

describe('toBrandWizardFacts', () => {
  const integrations = { shiprocket: { connected: true }, razorpay: { connected: true } } as Parameters<
    typeof toBrandWizardFacts
  >[1]['integrations'];

  it('takes what the server knows of the accounts', () => {
    expect(toBrandWizardFacts(blankBrand, { shipping_mode: 'OWN_SHIPROCKET', integrations })).toMatchObject({
      shipping_mode: 'OWN_SHIPROCKET',
      shiprocket_connected: true,
      razorpay_connected: true,
    });
  });

  it('reads a brand the server has not answered for as connected to nothing', () => {
    expect(toBrandWizardFacts(blankBrand, {})).toMatchObject({
      shipping_mode: null,
      shiprocket_connected: false,
      razorpay_connected: false,
      consent_signed: false,
    });
  });
});
