import { describe, expect, it } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useTranslation } from '@duncit/app-settings';
import { BLANK_SOURCE, LINK_KINDS, sourceSchema, toSourceInput, waysFor } from './source.form';

const translator = () => renderHook(() => useTranslation()).result.current.t;
const messages = (value: unknown) => {
  const result = sourceSchema(translator()).safeParse(value);
  return result.success ? [] : result.error.issues.map(({ message }) => message);
};

describe('account or link form', () => {
  it('offers a connected account only for our own side', () => {
    expect(waysFor('COMPETITOR')).toEqual(['LINK', 'WHATSAPP']);
    expect(waysFor('OWN')).toEqual(['LINK', 'WHATSAPP', 'ACCOUNT']);
  });

  it('never offers a WhatsApp group as a link: it is picked from the list', () => {
    expect(LINK_KINDS).not.toContain('WHATSAPP_GROUP');
    expect(LINK_KINDS).toContain('REFERENCE');
  });

  it('needs what the chosen way needs, and nothing else', () => {
    expect(messages(BLANK_SOURCE)).toEqual(['Paste a link, or type the account’s name.']);
    expect(messages({ ...BLANK_SOURCE, link: 'misfits.net.in' })).toEqual([]);
    expect(messages({ ...BLANK_SOURCE, way: 'WHATSAPP' })).toEqual(['Pick a group.']);
    expect(messages({ ...BLANK_SOURCE, way: 'WHATSAPP', group: '1@g.us' })).toEqual([]);
    expect(messages({ ...BLANK_SOURCE, way: 'ACCOUNT' })).toEqual(['Pick an account.']);
    expect(messages({ ...BLANK_SOURCE, way: 'ACCOUNT', account: 'a1' })).toEqual([]);
  });

  it('takes Google Maps with no address: it is searched for by name', () => {
    expect(messages({ ...BLANK_SOURCE, kind: 'GOOGLE_PLACE' })).toEqual([]);
    expect(toSourceInput({ ...BLANK_SOURCE, kind: 'GOOGLE_PLACE' }, 'COMPETITOR', 'c1')).toEqual({ competitor_id: 'c1', label: '', link: 'https://maps.google.com/', kind: 'GOOGLE_PLACE' });
  });

  it('keeps the label and the link within the server’s limits', () => {
    expect(messages({ ...BLANK_SOURCE, link: 'a.in', label: 'x'.repeat(81) })).toEqual(['Keep it under 80 characters.']);
    expect(messages({ ...BLANK_SOURCE, link: 'x'.repeat(501) })).toEqual(['Keep it under 500 characters.']);
  });

  it('sends only the way that was picked, for the right owner', () => {
    const all = { ...BLANK_SOURCE, link: 'misfits.net.in', group: '1@g.us', account: 'a1', label: 'Main' };
    expect(toSourceInput(all, 'COMPETITOR', 'c1')).toEqual({ competitor_id: 'c1', label: 'Main', link: 'misfits.net.in', kind: null });
    expect(toSourceInput({ ...all, way: 'WHATSAPP' }, 'COMPETITOR', 'c1')).toEqual({ competitor_id: 'c1', label: 'Main', whatsapp_group_jid: '1@g.us' });
    expect(toSourceInput({ ...all, way: 'ACCOUNT' }, 'OWN', 'b1')).toEqual({ business_id: 'b1', label: 'Main', social_account_id: 'a1' });
  });
});
