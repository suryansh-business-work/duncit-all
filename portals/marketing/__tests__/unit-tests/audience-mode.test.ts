import { print } from 'graphql';
import { describe, expect, it } from 'vitest';
import { allFallbackEntries, createTranslator } from '@duncit/app-settings';
import { AUDIENCE_MODES, modeLabel, modeOptions, modeText, syncedText } from '../../src/pages/audiences-page/mode';
import { AUDIENCE_PATHS, canUseCrmAudience } from '../../src/pages/audiences-page/paths';
import { audienceOptionLabel } from '../../src/lib/reach';
import { AUDIENCE_LISTS_FOR_CAMPAIGN } from '../../src/pages/marketing-campaigns-page/queries';
import { AUDIENCE_LISTS_FOR_NOTIF } from '../../src/pages/notifications-page/queries';
import { AUDIENCE_LISTS_FOR_POPUP } from '../../src/pages/app-popups-page/queries';

const { t } = createTranslator({ locale: 'en-IN', fallback: allFallbackEntries() });

describe('how a list updates', () => {
  it('is said in words, each way its own', () => {
    expect(AUDIENCE_MODES.map((mode) => modeLabel(t, mode))).toEqual(['Live', 'Fixed', 'Live, add only']);
    expect(new Set(AUDIENCE_MODES.map((mode) => modeText(t, mode))).size).toBe(3);
    expect(modeText(t, 'FIXED')).toBe('Saves who matches now. Nobody is added or removed later.');
    expect(modeOptions(t)).toEqual([
      { value: 'LIVE', label: 'Live' },
      { value: 'FIXED', label: 'Fixed' },
      { value: 'GROWING', label: 'Live, add only' },
    ]);
  });

  it('says when its members were taken, for the two that store them', () => {
    expect(syncedText(t, 'FIXED', '30 Nov 2026')).toBe('Fixed on 30 Nov 2026');
    expect(syncedText(t, 'GROWING', '30 Nov 2026')).toBe('New matches last added 30 Nov 2026');
    expect(syncedText(t, 'LIVE', '30 Nov 2026')).toBe('');
    expect(syncedText(t, 'FIXED', '')).toBe('');
  });
});

describe('who may build a CRM audience', () => {
  it.each([
    [['SUPER_ADMIN'], true],
    [['MARKETING_MANAGER'], true],
    [['CRM_MANAGER'], true],
    [['CITY_ADMIN', 'MARKETING_MANAGER'], true],
    [['CITY_ADMIN'], false],
    [['COMMUNICATIONS_MANAGER'], false],
    [['MARKETING_EDITOR'], false],
    [[], false],
    [null, false],
    [undefined, false],
  ])('%p → %p', (roles, allowed) => {
    expect(canUseCrmAudience(roles)).toBe(allowed);
  });
});

describe('where each kind lives', () => {
  it('a list is at its own address, whichever kind it is', () => {
    expect(AUDIENCE_PATHS.list('l1')).toBe('/audience/l1');
    expect([AUDIENCE_PATHS.hub, AUDIENCE_PATHS.inApp, AUDIENCE_PATHS.crm]).toEqual(['/audience', '/audience/in-app', '/audience/crm']);
  });
});

describe('what each dropdown is offered', () => {
  it('an email goes to lists of either kind', () => {
    const query = print(AUDIENCE_LISTS_FOR_CAMPAIGN);
    expect(query).toContain('audienceLists(kinds: [IN_APP, CRM])');
    expect(query).toMatch(/\bkind\b/);
  });

  // A lead has no account: nothing to notify and no app to show a popup in.
  it('a notification and a popup are only ever offered lists of accounts', () => {
    for (const query of [AUDIENCE_LISTS_FOR_NOTIF, AUDIENCE_LISTS_FOR_POPUP]) {
      expect(print(query)).toMatch(/audienceLists \{/);
      expect(print(query)).not.toContain('CRM');
    }
  });
});

describe('a list in a dropdown', () => {
  it('says how many it holds, and that they are leads when they are', () => {
    expect(audienceOptionLabel(t, { name: 'Pune regulars', kind: 'IN_APP', member_count: 1284 })).toBe('Pune regulars · 1,284');
    expect(audienceOptionLabel(t, { name: 'Pune venues', kind: 'CRM', member_count: 1284 })).toBe('Pune venues · 1,284 leads');
    expect(audienceOptionLabel(t, { name: 'Empty', kind: 'CRM', member_count: 0 })).toBe('Empty · 0 leads');
  });
});
