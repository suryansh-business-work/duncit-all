import '../fixtures.upper';
import { activityNote, mapsLink, strategicTypeOf } from '../../strategic.crm';

describe('strategic CRM helpers', () => {
  it('know which lead kinds have a strategic type', () => {
    expect(strategicTypeOf('HOST_LEAD')).toBe('HOST');
    expect(strategicTypeOf('VENUE_LEAD')).toBe('VENUE');
    expect(strategicTypeOf('COMMUNITY_LEAD')).toBe('COMMUNITY');
    expect(strategicTypeOf('ECOMM_LEAD')).toBeNull();
  });

  it('write a map link the CRM can read the pin back from', () => {
    expect(mapsLink(12.9716, 77.6412)).toBe('https://www.google.com/maps/search/?api=1&query=12.9716,77.6412');
  });

  it('write a timeline note as plain text, by nobody in particular', () => {
    expect(activityNote('Onboarding completed', 'Linked')).toMatchObject({ type: 'NOTE', summary: 'Onboarding completed', body_text: 'Linked', body_html: '', created_by: null });
  });
});
