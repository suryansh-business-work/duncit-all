import { describe, expect, it } from 'vitest';

import { blankBrand, brandSchema, makeBrandSchema, toBrandFormValues, toBrandSaveInput } from '../src/schemas/brand';

/** Messages come back as their keys, so a rule is asserted by WHICH one fired. */
const t = (key: string) => key;

const schema = makeBrandSchema(t);

const filled = {
  ...blankBrand,
  brand_name: 'Paws',
  description: 'Handmade collars and leashes for city dogs.',
  website_url: 'https://paws.example.com',
  instagram_url: 'https://instagram.com/paws',
  contact_email: 'hi@paws.in',
  contact_phone: '+91 98450 12345',
  gstin: '29ABCDE1234F1Z5',
  pan: 'ABCDE1234F',
  established_year: '2019',
  address_line1: '221B, Indiranagar 2nd Stage',
  postal_code: '560038',
  ifsc_code: 'HDFC0001234',
  upi_id: 'paws.store@okhdfc',
};

const errorsOf = (input: Record<string, unknown>) => {
  const result = schema.safeParse(input);
  return result.success ? [] : result.error.issues.map((issue) => `${issue.path.join('.')}=${issue.message}`);
};

describe('the brand wizard schema', () => {
  it('accepts a blank draft and a fully filled brand', () => {
    expect(errorsOf(blankBrand)).toEqual([]);
    expect(errorsOf(filled)).toEqual([]);
  });

  it.each([
    ['description', 'Too short', 'partners.brandWizard.validation.descriptionMin'],
    ['website_url', 'paws.example.com', 'partners.brandWizard.validation.url'],
    ['instagram_url', 'instagram/paws', 'partners.brandWizard.validation.url'],
    ['contact_email', 'hi@', 'partners.brandWizard.validation.email'],
    ['contact_phone', '12345', 'partners.brandWizard.validation.phone'],
    ['gstin', '29ABCDE', 'partners.brandWizard.validation.gstin'],
    ['pan', 'ABC123', 'partners.brandWizard.validation.pan'],
    ['established_year', '19', 'partners.brandWizard.validation.establishedYear'],
    ['address_line1', 'Lane 4', 'partners.brandWizard.validation.addressMin'],
    ['postal_code', '5600', 'partners.brandWizard.validation.pincode'],
    ['ifsc_code', 'HDFC1234', 'partners.brandWizard.validation.ifsc'],
    ['upi_id', 'paws-store', 'partners.brandWizard.validation.upi'],
  ])('refuses a malformed %s on its own step', (field, value, message) => {
    expect(errorsOf({ ...filled, [field]: value })).toEqual([`${field}=${message}`]);
  });

  it('keeps the lenient draft schema’s own email rule', () => {
    expect(brandSchema.safeParse({ ...blankBrand, contact_email: 'nope' }).success).toBe(false);
    expect(brandSchema.safeParse({ ...blankBrand, contact_email: '' }).success).toBe(true);
  });
});

describe('toBrandFormValues', () => {
  it('starts a new brand blank, with the account’s email', () => {
    expect(toBrandFormValues(null, 'me@paws.in')).toEqual({ ...blankBrand, contact_email: 'me@paws.in' });
    expect(toBrandFormValues(undefined, '').contact_email).toBe('');
  });

  it('fills a saved brand, skipping missing parts and falling back where it has none', () => {
    const values = toBrandFormValues(
      {
        brand_name: 'Paws',
        tagline: null,
        city: '',
        contact_email: '',
        country: '',
        established_year: 2019,
        product_categories: ['Pets'],
        documents: [{ type: 'GST', url: 'https://cdn.example.com/gst.pdf' }],
      },
      'me@paws.in',
    );
    expect(values).toMatchObject({
      brand_name: 'Paws',
      tagline: '',
      city: '',
      contact_email: 'me@paws.in',
      country: 'India',
      established_year: '2019',
      product_categories: ['Pets'],
      documents: [{ type: 'GST', url: 'https://cdn.example.com/gst.pdf' }],
    });
  });

  it('reads a brand with no year, categories or documents, and no account email', () => {
    const values = toBrandFormValues({ contact_email: 'hi@paws.in', country: 'Nepal', established_year: null }, '');
    expect(values).toMatchObject({ contact_email: 'hi@paws.in', country: 'Nepal', established_year: '', product_categories: [], documents: [] });
    expect(toBrandFormValues({}, '').contact_email).toBe('');
  });
});

describe('toBrandSaveInput', () => {
  it('sends the year as a number and only documents that carry a file', () => {
    const input = toBrandSaveInput({
      ...filled,
      documents: [
        { type: 'GST', url: 'https://cdn.example.com/gst.pdf' },
        { type: 'PAN', url: '' },
      ],
    });
    expect(input.established_year).toBe(2019);
    expect(input.documents).toEqual([{ type: 'GST', url: 'https://cdn.example.com/gst.pdf' }]);
  });

  it('sends no year when none, or a non-number, was typed', () => {
    expect(toBrandSaveInput(blankBrand).established_year).toBeNull();
    expect(toBrandSaveInput({ ...blankBrand, established_year: 'abcd' }).established_year).toBeNull();
  });
});

describe('the optional TAN', () => {
  it('accepts no TAN, a blank one and a well-formed one in either case', () => {
    expect(errorsOf(filled)).toEqual([]);
    expect(errorsOf({ ...filled, tan: '' })).toEqual([]);
    expect(errorsOf({ ...filled, tan: 'PNEA12345B' })).toEqual([]);
    expect(errorsOf({ ...filled, tan: ' pnea12345b ' })).toEqual([]);
  });

  it('refuses a malformed TAN with its own sentence', () => {
    expect(errorsOf({ ...filled, tan: 'PNEA1234B' })).toEqual(['tan=partners.brandWizard.validation.tan']);
  });

  it('carries a TAN into the form and the save input only when the server sent one', () => {
    const asked = toBrandFormValues({ brand_name: 'Paws', tan: 'PNEA12345B' }, '');
    expect(asked.tan).toBe('PNEA12345B');
    expect(toBrandSaveInput(asked)).toHaveProperty('tan', 'PNEA12345B');
    expect(toBrandFormValues({ brand_name: 'Paws', tan: '' }, '').tan).toBe('');

    const notAsked = toBrandFormValues({ brand_name: 'Paws' }, '');
    expect(toBrandSaveInput(notAsked)).not.toHaveProperty('tan');
    expect(toBrandSaveInput(toBrandFormValues({ brand_name: 'Paws', tan: null }, ''))).not.toHaveProperty('tan');
    expect(toBrandSaveInput(toBrandFormValues(null, 'a@duncit.com'))).not.toHaveProperty('tan');
  });
});
