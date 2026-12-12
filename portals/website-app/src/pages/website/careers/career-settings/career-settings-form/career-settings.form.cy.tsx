import { describe, expect, it } from 'vitest';
import {
  careerSettingsSchema,
  toCareerSettingsInput,
  toCareerSettingsValues,
  type CareerSettingsFormValues,
} from './career-settings.types';
import { makeCareerSettings } from '../../../../../../__tests__/mocks/careers.mock';

const schema = careerSettingsSchema((key, options) => (options ? `${key} ${Object.values(options.vars).join(' ')}` : key));
const valid: CareerSettingsFormValues = toCareerSettingsValues(makeCareerSettings());

const refused = (over: Partial<CareerSettingsFormValues>) => {
  const result = schema.safeParse({ ...valid, ...over });
  return result.success ? [] : result.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`);
};

const error = (key: string) => `websiteApp.careers.errors.${key}`;

describe('careerSettingsSchema', () => {
  it('accepts the saved settings', () => {
    expect(refused({})).toEqual([]);
  });

  it('requires a real HR email', () => {
    expect(refused({ hr_email: ' ' })[0]).toBe(`hr_email: ${error('required')} websiteApp.careers.settings.hrEmail`);
    expect(refused({ hr_email: 'hr@' })).toEqual([`hr_email: ${error('email')}`]);
    expect(refused({ hr_email: `${'a'.repeat(250)}@d.in` })).toEqual([`hr_email: ${error('tooLong')} 254`]);
  });

  it('holds the HR name to 120 characters', () => {
    expect(refused({ hr_name: 'a'.repeat(121) })).toEqual([`hr_name: ${error('tooLong')} 120`]);
  });

  it('takes a phone number or none', () => {
    expect(refused({ hr_phone: '' })).toEqual([]);
    expect(refused({ hr_phone: '12345' })).toEqual([`hr_phone: ${error('phone')}`]);
  });

  it('takes a two-letter country or none, upper-cased', () => {
    expect(refused({ country_code: '' })).toEqual([]);
    expect(refused({ country_code: 'IND' })).toEqual([`country_code: ${error('country')}`]);
    expect(schema.parse({ ...valid, country_code: ' ae ' }).country_code).toBe('AE');
  });

  it('takes 0 to 365 whole days', () => {
    for (const days of ['0', '365']) expect(refused({ default_expiry_days: days })).toEqual([]);
    for (const days of ['', '-1', '366', '1.5', 'ten']) {
      expect(refused({ default_expiry_days: days })).toEqual([`default_expiry_days: ${error('wholeNumber')} 365`]);
    }
    expect(toCareerSettingsInput(schema.parse(valid)).default_expiry_days).toBe(30);
  });
});
