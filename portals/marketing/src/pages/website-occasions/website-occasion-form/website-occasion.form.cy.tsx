import { describe, expect, it } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useTranslation } from '@duncit/app-settings';
import { defOf, MAIN_SITE, makeOccasion, makeOccasionComponent, OCCASION_REGISTRY_MAP } from '../../../../__tests__/mocks/website-experience.mock';
import { newComponent } from '../../website-experience/values';
import { MAX_WINDOWS, newOccasionValues, occasionSchema, toOccasionInput, toOccasionValues, type OccasionFormValues } from './website-occasion.types';

const translator = () => renderHook(() => useTranslation()).result.current.t;
const TYPES = [
  { key: 'DIWALI', name: 'Diwali', movable: true },
  { key: 'CHRISTMAS', name: 'Christmas', movable: false },
];
const ahead = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();
const showing = (from: number, to: number) => ({ starts_at: ahead(from), ends_at: ahead(to) });
const confetti = () => newComponent(defOf('CONFETTI'), [MAIN_SITE]);
const values = (over: Partial<OccasionFormValues> = {}): OccasionFormValues => ({
  ...newOccasionValues(OCCASION_REGISTRY_MAP, 'Asia/Kolkata', TYPES),
  name: 'Christmas lights',
  occasion_type: 'CHRISTMAS',
  sites: ['MAIN'],
  components: [confetti()],
  ...showing(10, 14),
  ...over,
});
const wrong = (form: OccasionFormValues, complete = true) => {
  const read = occasionSchema(TYPES)(translator(), { registry: OCCASION_REGISTRY_MAP, complete }).safeParse(form);
  return read.success ? [] : read.error.issues.map(({ path, message }) => `${path.join('.')}: ${message}`);
};

describe('an occasion', () => {
  it('that has everything can be published', () => {
    expect(wrong(values())).toEqual([]);
  });

  it('needs to be of some kind, even as a draft', () => {
    expect(wrong(values({ occasion_type: '' }), false)).toEqual(['occasion_type: This is needed.']);
  });

  it('shows something, on some website', () => {
    expect(wrong(values({ sites: [], components: [{ ...confetti(), enabled: false }] }))).toEqual(
      expect.arrayContaining(['sites: Pick at least one website.', 'components: Nothing would show: add a component, or turn one on.']),
    );
  });

  it('is kept to real pages', () => {
    expect(wrong(values({ pages: ['about'], exclude_pages: ['blog'] }))).toEqual(['pages: A page starts with /, such as /about or /blog/*.', 'exclude_pages: A page starts with /, such as /about or /blog/*.']);
  });
});

describe('when it shows', () => {
  it('needs both dates, in order and ahead', () => {
    expect(wrong(values({ starts_at: '', ends_at: '' }))).toEqual(['starts_at: This is needed.', 'ends_at: This is needed.']);
    expect(wrong(values(showing(5, 2)))).toEqual(['ends_at: The end must be after the start.']);
    expect(wrong(values(showing(-9, -2)))).toEqual(['ends_at: This end has passed already.']);
    expect(wrong(values({ starts_at: '', ends_at: '' }), false)).toEqual([]);
  });

  it('lasts two months at most', () => {
    expect(wrong(values(showing(1, 62)))).toEqual(['ends_at: An occasion lasts at most 60 days.']);
    expect(wrong(values(showing(1, 60)))).toEqual([]);
  });

  it('comes back every year only when its date does not move', () => {
    expect(wrong(values({ recurrence: 'ANNUAL' }))).toEqual([]);
    // It comes back: dates that have passed are last year's.
    expect(wrong(values({ recurrence: 'ANNUAL', ...showing(-300, -298) }))).toEqual([]);
    expect(wrong(values({ occasion_type: 'DIWALI', recurrence: 'ANNUAL' }), false)).toEqual(['recurrence: The date of this occasion moves every year. Give the dates of each year.']);
  });

  it('is given year by year when its date moves', () => {
    const diwali = (windows: OccasionFormValues['windows']) => wrong(values({ occasion_type: 'DIWALI', recurrence: 'CUSTOM', windows }));
    expect(diwali([])).toEqual(['windows: Give the dates of at least one year.']);
    expect(diwali([{ starts_at: '', ends_at: '' }])).toEqual(['windows.0.starts_at: This is needed.', 'windows.0.ends_at: This is needed.']);
    expect(diwali([showing(10, 14), showing(375, 379)])).toEqual([]);
    expect(diwali([showing(10, 5)])).toEqual(['windows.0.ends_at: The end must be after the start.']);
    expect(diwali([showing(10, 14), showing(375, 379), showing(12, 16)])).toEqual(['windows.2.starts_at: These dates overlap another year’s.']);
    expect(diwali([showing(1, 100)])).toEqual(['windows.0.ends_at: An occasion lasts at most 60 days.']);
    expect(diwali(Array(MAX_WINDOWS + 1).fill({ starts_at: '', ends_at: '' }))).toContain('windows: At most 15.');
  });
});

describe('between the form and the API', () => {
  it('starts blank, and with a year to give when a template’s date moves', () => {
    expect(newOccasionValues(OCCASION_REGISTRY_MAP, 'Asia/Kolkata', TYPES)).toMatchObject({ occasion_type: '', recurrence: 'NONE', windows: [], sites: [] });
    const template = { key: 'diwali', name: 'Diwali', description: 'Lights', occasion_type: 'DIWALI', components: [makeOccasionComponent()] };
    expect(newOccasionValues(OCCASION_REGISTRY_MAP, 'Asia/Kolkata', TYPES, template)).toMatchObject({ name: 'Diwali', occasion_type: 'DIWALI', recurrence: 'CUSTOM', windows: [{ starts_at: '', ends_at: '' }], components: [{ type: 'GREETING_STRIP' }] });
    expect(newOccasionValues(OCCASION_REGISTRY_MAP, 'Asia/Kolkata', TYPES, { ...template, occasion_type: 'CHRISTMAS' })).toMatchObject({ recurrence: 'NONE', windows: [] });
  });

  it('reads a saved occasion and sends back the dates its kind of repeating has', () => {
    const form = toOccasionValues(makeOccasion({ pages: ['/about'] }), OCCASION_REGISTRY_MAP);
    expect(form.windows).toEqual([{ starts_at: '2027-10-28T18:30:00.000Z', ends_at: '2027-10-30T18:30:00.000Z' }]);
    const input = toOccasionInput(form, OCCASION_REGISTRY_MAP);
    expect(input).toMatchObject({ name: 'Diwali lights', occasion_type: 'DIWALI', recurrence: 'CUSTOM', starts_at: null, ends_at: null, windows: form.windows, pages: ['/about'], priority: 50 });
    expect(input.components).toEqual([expect.objectContaining({ id: 'comp-strip-1', type: 'GREETING_STRIP', enabled: true })]);
    const once = toOccasionInput({ ...form, recurrence: 'NONE', starts_at: '2027-01-01T00:00:00.000Z' }, OCCASION_REGISTRY_MAP);
    expect(once).toMatchObject({ starts_at: '2027-01-01T00:00:00.000Z', ends_at: null, windows: [] });
  });

  it('keeps a year that is half written out of a draft', () => {
    const input = toOccasionInput(values({ recurrence: 'CUSTOM', windows: [{ starts_at: ahead(3), ends_at: '' }, showing(10, 14)] }), OCCASION_REGISTRY_MAP);
    expect(input.windows).toHaveLength(1);
  });
});
