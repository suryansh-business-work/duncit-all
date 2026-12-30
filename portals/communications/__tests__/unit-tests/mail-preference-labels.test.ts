/** What a preference change reads as: how, where and why, and the difference between "Not recorded" and "Not given". */
import { describe, expect, it } from 'vitest';
import { allFallbackEntries, createTranslator } from '@duncit/app-settings';
import {
  MAIL_TRIGGERS,
  WA_TRIGGERS,
  actionLabel,
  reasonLabel,
  reasonOptions,
  sourceLabel,
  triggerLabel,
  triggerOptions,
} from '../../src/pages/mail-preferences-page/labels';

const { t } = createTranslator({ locale: 'en-IN', fallback: allFallbackEntries() });

describe('triggerLabel', () => {
  it.each([
    ['SIGNUP', 'The box on the sign-up form'],
    ['SETTINGS', 'One switch in settings'],
    ['SETTINGS_ALL', 'The switch for everything in settings'],
    ['UNSUBSCRIBE_LINK', 'The unsubscribe link in an email'],
    ['UNSUBSCRIBE_LINK_ALL', 'Unsubscribe from everything, from an email'],
    ['REPLY_KEYWORD', 'A STOP or START reply on WhatsApp'],
    ['TEAM_RECORDED', 'Recorded by the Duncit team'],
  ])('says what %s was', (trigger, label) => {
    expect(triggerLabel(t, trigger)).toBe(label);
  });

  it.each(['', 'SOMETHING_NEW'])('says "Not recorded" for %j', (trigger) => {
    expect(triggerLabel(t, trigger)).toBe('Not recorded');
  });

  it('offers every way its channel has, in words and not in keys', () => {
    for (const triggers of [MAIL_TRIGGERS, WA_TRIGGERS]) {
      const options = triggerOptions(t, triggers);
      expect(options.map((option) => option.value)).toEqual([...triggers]);
      expect(options.every((option) => option.label !== 'Not recorded' && option.label !== option.value)).toBe(true);
    }
  });
});

describe('sourceLabel', () => {
  it.each([
    ['MWEB', 'mweb.duncit.com', 'Mobile web · mweb.duncit.com'],
    ['NATIVE', 'android', 'Android app'],
    ['NATIVE', 'ios', 'iOS app'],
    ['NATIVE', 'native.duncit.com', 'Mobile app · native.duncit.com'],
    ['NATIVE', '', 'Mobile app'],
    ['WEBSITE', 'partners', 'Website · partners'],
    ['PORTAL', 'communications', 'Staff console · communications'],
    ['CRM', '', 'CRM'],
    ['SERVER', '', 'Duncit server'],
    // A surface this build has no name for still says which one it was.
    ['KIOSK', 'lobby', 'KIOSK · lobby'],
  ])('reads %s / %j as %s', (source, detail, label) => {
    expect(sourceLabel(t, source, detail)).toBe(label);
  });

  it('says "Not recorded" when the surface was not kept, whatever the detail', () => {
    expect(sourceLabel(t, '', '')).toBe('Not recorded');
    expect(sourceLabel(t, '', 'android')).toBe('Not recorded');
  });
});

describe('reasonLabel', () => {
  it('reads each reason in words', () => {
    const labels = ['TOO_MANY', 'NOT_RELEVANT', 'NEVER_ASKED', 'PRIVACY', 'OTHER'].map((reason) =>
      reasonLabel(t, { enabled: false, reason, trigger: 'SETTINGS' }),
    );
    expect(labels).toEqual(['Too many messages', 'Not useful to me', 'I never asked for these', 'Privacy', 'Something else']);
    expect(reasonOptions(t).map((option) => option.label)).toEqual(labels);
  });

  it('is "Not given" when the person was asked and said nothing, "Not recorded" when it predates asking', () => {
    expect(reasonLabel(t, { enabled: false, reason: '', trigger: 'SETTINGS' })).toBe('Not given');
    expect(reasonLabel(t, { enabled: false, reason: '', trigger: '' })).toBe('Not recorded');
  });

  it('has no why for switching something back on, even if a reason is stored', () => {
    expect(reasonLabel(t, { enabled: true, reason: '', trigger: 'SETTINGS' })).toBe('—');
    expect(reasonLabel(t, { enabled: true, reason: 'PRIVACY', trigger: 'SETTINGS' })).toBe('—');
  });

  it('shows a reason it has no words for as it was stored', () => {
    expect(reasonLabel(t, { enabled: false, reason: 'MOVED_AWAY', trigger: 'SETTINGS' })).toBe('MOVED_AWAY');
  });
});

describe('actionLabel', () => {
  it('names both directions', () => {
    expect(actionLabel(t, false)).toBe('Opted out');
    expect(actionLabel(t, true)).toBe('Opted back in');
  });
});
