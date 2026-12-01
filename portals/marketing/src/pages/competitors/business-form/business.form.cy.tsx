import { describe, expect, it } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useTranslation } from '@duncit/app-settings';
import { businessSchema, toBusinessInput, toBusinessValues } from './business.form';
import type { Business } from '../types';

const translator = () => renderHook(() => useTranslation()).result.current.t;
const messages = (value: unknown) => {
  const result = businessSchema(translator()).safeParse(value);
  return result.success ? [] : result.error.issues.map(({ message }) => message);
};

const business: Business = {
  id: 'b1',
  name: 'Pods',
  description: 'Small meetups',
  keywords: ['meetup'],
  cities: ['Lucknow'],
  weights: [{ key: 'REACH', weight: 40 }],
  is_active: false,
  syncing: false,
  comparing: false,
  analysis_error: '',
  last_synced_at: null,
  last_analysis_at: null,
  next_analysis_at: null,
};

describe('business form', () => {
  it('starts empty and active for a new business, and from what is saved for another', () => {
    expect(toBusinessValues(null)).toEqual({ name: '', description: '', keywords: [], cities: [], is_active: true });
    expect(toBusinessValues(business)).toEqual({ name: 'Pods', description: 'Small meetups', keywords: ['meetup'], cities: ['Lucknow'], is_active: false });
  });

  it('needs a name, and keeps the lists within the server’s limits', () => {
    const values = toBusinessValues(business);
    expect(messages(values)).toEqual([]);
    expect(messages({ ...values, name: ' P ' })).toEqual(['Give it a name of at least 2 characters.']);
    expect(messages({ ...values, keywords: ['x'.repeat(61)] })).toEqual(['Keep it under 60 characters.']);
    expect(messages({ ...values, cities: Array.from({ length: 31 }, (_unused, index) => `City ${index}`) })).toEqual(['Add up to 30.']);
  });

  it('carries the weights along, and null follows Settings', () => {
    expect(toBusinessInput(toBusinessValues(business), business.weights)).toMatchObject({ name: 'Pods', weights: [{ key: 'REACH', weight: 40 }] });
    expect(toBusinessInput(toBusinessValues(business), null)).toMatchObject({ weights: null });
  });
});
