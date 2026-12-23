import { describe, expect, it } from 'vitest';
import { PARTNER_SECTIONS } from '../../config/partner-sections';
import { LEARNING_STUDIO_PARAM, STUDIO_LEARNING_APP } from './learning';

describe('STUDIO_LEARNING_APP', () => {
  it('lists each studio under the duncit.com/apps id Support tags its Learnings with', () => {
    expect(STUDIO_LEARNING_APP).toEqual({ VENUE: 'venue', HOST: 'host', CLUB: 'club', ECOMM: 'brand' });
  });

  it('names an apps id for every studio this console offers', () => {
    for (const section of PARTNER_SECTIONS) {
      expect(STUDIO_LEARNING_APP[section.mode]).toMatch(/^[a-z]+$/);
    }
  });

  it('keeps the studio choice in ?studio=', () => {
    expect(LEARNING_STUDIO_PARAM).toBe('studio');
  });
});
