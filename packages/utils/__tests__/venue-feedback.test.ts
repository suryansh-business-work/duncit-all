/**
 * A guest's Duncit feedback, as mWeb and the Duncit app send it: the limits
 * match the server's, the mapper sends only what the guest rated, and an edit
 * starts from what the guest already said.
 */
import { describe, expect, it } from 'vitest';

import {
  VENUE_FEEDBACK_CATEGORIES,
  VENUE_FEEDBACK_LIMITS,
  VENUE_FEEDBACK_TAGS,
  VENUE_FEEDBACK_WINDOW_DAYS,
  toVenueFeedbackInput,
  venueFeedbackDefaults,
  venueFeedbackTagKey,
} from '../src/venue-feedback';

const VENUE = '64b7f0c2a1b2c3d4e5f60718';
const VISIT = '64b7f0c2a1b2c3d4e5f60719';

describe('venue feedback limits', () => {
  it('keeps the server limits: 1000 characters, 8 tags, 1 to 5 stars, 60 days', () => {
    expect(VENUE_FEEDBACK_LIMITS).toEqual({ commentMax: 1000, tagsMax: 8, starMin: 1, starMax: 5 });
    expect(VENUE_FEEDBACK_WINDOW_DAYS).toBe(60);
  });

  it('lists the six categories the server accepts, and no more tags than may be sent', () => {
    expect(VENUE_FEEDBACK_CATEGORIES).toEqual(['FOOD_BEVERAGE', 'SERVICE', 'CLEANLINESS', 'AMBIENCE', 'VALUE', 'ACCESSIBILITY']);
    expect(VENUE_FEEDBACK_TAGS.length).toBeLessThanOrEqual(VENUE_FEEDBACK_LIMITS.tagsMax);
    for (const tag of VENUE_FEEDBACK_TAGS) expect(tag.length).toBeLessThanOrEqual(30);
  });
});

describe('venueFeedbackTagKey', () => {
  it('gives the label key of a known tag', () => {
    expect(venueFeedbackTagKey('friendly')).toBe('venueFeedback.tags.friendly');
  });

  it('gives null for a tag this client does not know, so it is shown as typed', () => {
    expect(venueFeedbackTagKey('live music')).toBeNull();
    expect(venueFeedbackTagKey('')).toBeNull();
  });
});

describe('toVenueFeedbackInput', () => {
  it('sends a visit with its rated categories, trimmed comment, tags and consent', () => {
    expect(
      toVenueFeedbackInput(VENUE, {
        experienceId: VISIT,
        overall: 4,
        categories: { SERVICE: 5, CLEANLINESS: 3 },
        comment: '  Lovely evening ',
        tags: ['friendly'],
        followUpConsent: true,
      }),
    ).toEqual({
      venue_id: VENUE,
      experience: 'ATTENDANCE',
      experience_id: VISIT,
      overall: 4,
      categories: [
        { category: 'SERVICE', rating: 5 },
        { category: 'CLEANLINESS', rating: 3 },
      ],
      comment: 'Lovely evening',
      tags: ['friendly'],
      follow_up_consent: true,
    });
  });

  it('leaves out unrated categories and an empty comment', () => {
    const input = toVenueFeedbackInput(VENUE, {
      experienceId: VISIT,
      overall: 2,
      categories: { SERVICE: 0, VALUE: undefined },
      comment: '   ',
      tags: [],
      followUpConsent: false,
    });
    expect(input.categories).toEqual([]);
    expect(input).not.toHaveProperty('comment');
    expect(input.follow_up_consent).toBe(false);
  });
});

describe('venueFeedbackDefaults', () => {
  it('starts a new visit empty, with no stars and consent off', () => {
    expect(venueFeedbackDefaults(VISIT)).toEqual({
      experienceId: VISIT,
      overall: 0,
      categories: {},
      comment: '',
      tags: [],
      followUpConsent: false,
    });
    expect(venueFeedbackDefaults(VISIT, null).overall).toBe(0);
  });

  it('starts an edit from what was given, dropping categories this client does not know', () => {
    const given = {
      overall: 3,
      categories: [
        { category: 'AMBIENCE', rating: 4 },
        { category: 'PARKING', rating: 1 },
      ],
      comment: 'Too loud',
      tags: ['noisy'],
      follow_up_consent: true,
    };
    const values = venueFeedbackDefaults(VISIT, given);
    expect(values).toEqual({
      experienceId: VISIT,
      overall: 3,
      categories: { AMBIENCE: 4 },
      comment: 'Too loud',
      tags: ['noisy'],
      followUpConsent: true,
    });
    values.tags.push('slow');
    expect(given.tags).toEqual(['noisy']);
  });
});
