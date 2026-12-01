import { describe, expect, it } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useTranslation } from '@duncit/app-settings';
import { competitorSchema, linkLines, toCompetitorInput, toCompetitorValues } from './competitor.form';

const translator = () => renderHook(() => useTranslation()).result.current.t;
const messages = (value: unknown) => {
  const result = competitorSchema(translator()).safeParse(value);
  return result.success ? [] : result.error.issues.map(({ message }) => message);
};

const values = { name: 'Misfits', description: '', notes: '', city: '', business_ids: ['b1'], status: 'ACTIVE' as const, links: '' };

describe('competitor form', () => {
  it('starts a new competitor in the business the page is on', () => {
    expect(toCompetitorValues(null, 'b1')).toEqual({ ...values, name: '' });
  });

  it('starts an existing one from what is saved, with no links to add', () => {
    const saved = { name: 'Misfits', description: 'Sports', notes: 'Strong in Gurugram', city: 'Gurugram', business_ids: ['b1', 'b2'], status: 'PAUSED' as const };
    expect(toCompetitorValues(saved, 'b9')).toEqual({ ...saved, links: '' });
  });

  it('needs a name of two letters and a business', () => {
    expect(messages(values)).toEqual([]);
    expect(messages({ ...values, name: ' M ' })).toEqual(['Give it a name of at least 2 characters.']);
    expect(messages({ ...values, business_ids: [] })).toEqual(['Pick at least one business.']);
  });

  it('keeps each field within the server’s limit', () => {
    expect(messages({ ...values, name: 'x'.repeat(81) })).toEqual(['Keep it under 80 characters.']);
    expect(messages({ ...values, notes: 'x'.repeat(2001) })).toEqual(['Keep it under 2000 characters.']);
    expect(messages({ ...values, links: 'x'.repeat(501) })).toEqual(['Keep it under 500 characters.']);
    expect(messages({ ...values, links: Array.from({ length: 26 }, (_unused, index) => `site${index}.in`).join('\n') })).toEqual(['Add up to 25 links at a time.']);
  });

  it('reads one link to a line and leaves the empty lines out', () => {
    expect(linkLines(' misfits.net.in \n\n https://instagram.com/misfits ')).toEqual(['misfits.net.in', 'https://instagram.com/misfits']);
  });

  it('sends links only with a new competitor', () => {
    expect(toCompetitorInput({ ...values, links: 'misfits.net.in' }, true)).toMatchObject({ name: 'Misfits', links: ['misfits.net.in'] });
    expect(toCompetitorInput({ ...values, links: 'misfits.net.in' }, false)).not.toHaveProperty('links');
  });
});
