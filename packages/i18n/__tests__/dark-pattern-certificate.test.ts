import { describe, expect, it } from 'vitest';
import { GRIEVANCE_BUNDLE, createTranslator, darkPatternCertificate, flattenCatalogue } from '../src';

const { t } = createTranslator({ locale: 'en', fallback: flattenCatalogue(GRIEVANCE_BUNDLE) });
const formatDate = (iso: string) => `day ${iso}`;
const audit = { audited_on: '2026-12-31', certified_by: 'Asha Rao, Director', current: true };

describe('darkPatternCertificate', () => {
  it('names the company, the local day of the audit and who signed it', () => {
    expect(darkPatternCertificate(t, { legal_name: ' Example Co ', dark_pattern_audit: audit }, formatDate)).toEqual({
      title: 'Dark-pattern self-audit certificate',
      body: 'Example Co was audited for dark patterns on day 2026-12-31T00:00:00, under the consumer protection guidelines, and was found free of them.',
      signedBy: 'Certified by Asha Rao, Director',
    });
  });

  it('shows no certificate without a current audit and a company name', () => {
    const lapsed = { legal_name: 'Example Co', dark_pattern_audit: { ...audit, current: false } };
    for (const company of [undefined, null, {}, { legal_name: 'Example Co' }, lapsed, { legal_name: '  ', dark_pattern_audit: audit }, { dark_pattern_audit: audit }]) {
      expect(darkPatternCertificate(t, company, formatDate)).toBeNull();
    }
  });
});
