import { describe, expect, it } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useTranslation } from '@duncit/app-settings';
import { sectionSchema, toSectionValues, toSettingsInput, toWeightRows, toWeightValues, weightsSchema } from './settings.form';
import type { SectionKeys } from './settings.types';
import { DIMENSIONS, type Settings } from '../types';

const translator = () => renderHook(() => useTranslation()).result.current.t;

const settings: Settings = {
  sync_enabled: true,
  sync_every_hours: 24,
  posts_per_source: 25,
  pages_per_site: 8,
  read_whatsapp: true,
  messages_per_group: 100,
  auto_attach_links: true,
  retention_days: 180,
  analysis_enabled: true,
  analysis_every_days: 7,
  suggestions_per_analysis: 8,
  discovery_enabled: false,
  discovery_every_days: 14,
  candidates_per_search: 15,
  intel_index: true,
  intel_own_knowledge: true,
  weights: [{ key: 'REACH', weight: 20 }],
  search_ready: true,
  instagram_ready: true,
  youtube_ready: false,
  whatsapp_ready: false,
  intel_documents: 3,
};

const keys: SectionKeys = { switches: ['sync_enabled'], numbers: ['sync_every_hours', 'retention_days'] };
const messages = (numbers: Record<string, string>) => {
  const result = sectionSchema(keys, translator()).safeParse({ switches: { sync_enabled: true }, numbers });
  return result.success ? [] : result.error.issues.map(({ message }) => message);
};

describe('settings section', () => {
  it('holds only its own settings, the numbers as they are typed', () => {
    expect(toSectionValues(settings, keys)).toEqual({ switches: { sync_enabled: true }, numbers: { sync_every_hours: '24', retention_days: '180' } });
  });

  it('reads the numbers as numbers and sends nothing else', () => {
    const parsed = sectionSchema(keys, translator()).parse({ switches: { sync_enabled: false }, numbers: { sync_every_hours: ' 12 ', retention_days: '90' } });
    expect(toSettingsInput(parsed)).toEqual({ sync_enabled: false, sync_every_hours: 12, retention_days: 90 });
  });

  it('refuses what is not a whole number, and what is outside the range', () => {
    expect(messages({ sync_every_hours: '24', retention_days: '180' })).toEqual([]);
    expect(messages({ sync_every_hours: '', retention_days: '180' })).toEqual(['Enter a whole number.']);
    expect(messages({ sync_every_hours: '6.5', retention_days: '180' })).toEqual(['Enter a whole number.']);
    expect(messages({ sync_every_hours: '5', retention_days: '180' })).toEqual(['Enter 6 or more.']);
    expect(messages({ sync_every_hours: '24', retention_days: '731' })).toEqual(['Enter 730 or less.']);
  });
});

describe('weights', () => {
  it('shows a dimension nobody weighed as 0', () => {
    expect(toWeightValues(settings.weights)).toMatchObject({ REACH: '20', WEB: '0' });
  });

  it('refuses a score of nothing and a weight over 100', () => {
    const schema = weightsSchema(translator());
    const zero = Object.fromEntries(DIMENSIONS.map((key) => [key, '0']));
    const none = schema.safeParse(zero);
    expect(none.success ? [] : none.error.issues.map(({ message }) => message)).toEqual(['At least one weight must be above 0.']);
    expect(schema.safeParse({ ...zero, REACH: '101' }).success).toBe(false);
    expect(toWeightRows(schema.parse({ ...zero, REACH: '30' }))[0]).toEqual({ key: 'REACH', weight: 30 });
    expect(toWeightRows(schema.parse({ ...zero, REACH: '30' }))).toHaveLength(DIMENSIONS.length);
  });
});
