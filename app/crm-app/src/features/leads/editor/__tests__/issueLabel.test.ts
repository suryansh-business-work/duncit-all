import { fallbackT } from '@/i18n/fallback';
import { issueLabel } from '../issueLabel';

/** The validation summary names each field as its form does, so a person can find what to fix. */
describe('issueLabel', () => {
  it('names a field by its own label for the kind', () => {
    expect(issueLabel('VENUE_LEAD', 'venue_name', fallbackT)).toBe('Venue Name');
    expect(issueLabel('CREATOR_LEAD', 'engagement_rate', fallbackT)).toBe('Engagement rate (%)');
    expect(issueLabel('HOST_LEAD', 'area', fallbackT)).toBe('Area / Locality');
  });

  it('names the row and the box of a contact, a service and a social link', () => {
    expect(issueLabel('ECOMM_LEAD', 'contacts[0].email', fallbackT)).toBe('Primary contact: Email');
    expect(issueLabel('ECOMM_LEAD', 'contacts[2].mobile_number', fallbackT)).toBe(
      'Contact 3: Mobile Number',
    );
    expect(issueLabel('ECOMM_LEAD', 'services_offered[1].description', fallbackT)).toBe(
      'Services Offered 2: What they offer',
    );
    expect(issueLabel('ECOMM_LEAD', 'social_links[0].url', fallbackT)).toBe('Social links 1: Link');
  });

  it('names a whole row, a list’s own error, and a path no field of the kind has', () => {
    expect(issueLabel('ECOMM_LEAD', 'services_offered[0].service', fallbackT)).toBe(
      'Services Offered 1',
    );
    expect(issueLabel('ECOMM_LEAD', 'social_links.root', fallbackT)).toBe('Social links');
    expect(issueLabel('ECOMM_LEAD', 'venue_name', fallbackT)).toBe('venue_name');
    expect(issueLabel('ECOMM_LEAD', '', fallbackT)).toBe('');
  });
});
