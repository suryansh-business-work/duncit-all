/**
 * The per-feature copy builders — the words three or more surfaces have to
 * render identically, resolved from one place so "Activity" and "Notifications"
 * can never name the same category on two screens.
 */
import { describe, expect, it } from 'vitest';
import { captchaCopy, captchaFallbackWord, CAPTCHA_FALLBACK_COPY } from '../src/captcha';
import {
  companyDetails,
  grievanceEscalationCopy,
  grievanceOfficerDetails,
  grievanceStatusCopy,
  grievanceTicketFieldCopy,
} from '../src/grievance';
import { mailCategoryCopy } from '../src/mail-preference';
import { policyAcceptanceMethodLabel } from '../src/policy-acceptance';
import { whatsappCategoryCopy } from '../src/whatsapp';
import { colorModeName, colorThemeName } from '../src/appearance';
import { brandSocialLinkLabel, brandSocialName, brandSocialTitle, brandSocialTooltip } from '../src/brand-social';
import { createTranslator } from '../src/translator';
import { allFallbackEntries } from '../src/bundles';

/** Answers `t:<key>`, so a test can tell a resolved label from a hard-coded one. */
const t = (key: string) => `t:${key}`;

const shipped = allFallbackEntries();

describe('captchaCopy', () => {
  it('resolves every word the widget draws through the translator', () => {
    expect(captchaCopy(t)).toEqual({
      title: 't:captcha.title',
      label: 't:captcha.label',
      hint: 't:captcha.hint',
      imageAlt: 't:captcha.imageAlt',
      refresh: 't:captcha.refresh',
      loading: 't:captcha.loading',
      unavailable: 't:captcha.unavailable',
      required: 't:captcha.required',
      wrong: 't:captcha.wrong',
      expired: 't:captcha.expired',
    });
  });

  // The Astro marketing sites have no translator at build time, so the same
  // words are read straight off the shipped bundle rather than written twice.
  it('ships a default-language copy with real words behind every field', () => {
    for (const [field, value] of Object.entries(CAPTCHA_FALLBACK_COPY)) {
      expect(value, field).not.toBe('');
      expect(value, field).not.toMatch(/^captcha\./);
    }
  });

  it('reads a word the bundle does not carry back as its own key', () => {
    // A missing word is a bug, not a blank label: the key is at least
    // greppable. The lookup is typed as possibly-undefined under the native
    // app's compiler, so this fallback is a contract rather than dead code.
    expect(captchaFallbackWord('captcha.somethingNew')).toBe('captcha.somethingNew');
  });

  it('reads each fallback word off the shipped bundle, not a second copy of it', () => {
    expect(CAPTCHA_FALLBACK_COPY.title).toBe(shipped['captcha.title']);
    expect(CAPTCHA_FALLBACK_COPY.expired).toBe(shipped['captcha.expired']);
  });
});

describe('grievanceEscalationCopy', () => {
  it('states the note and the three steps, in the order they happen', () => {
    const copy = grievanceEscalationCopy(t);

    expect(copy.title).toBe('t:grievance.escalationTitle');
    expect(copy.warning).toBe('t:grievance.escalationWarning');
    expect(copy.steps.map((step) => step.key)).toEqual(['raise', 'wait', 'escalate']);
    expect(copy.steps.map((step) => step.title)).toEqual([
      't:grievance.step.raise.title',
      't:grievance.step.wait.title',
      't:grievance.step.escalate.title',
    ]);
    expect(copy.steps.map((step) => step.body)).toEqual([
      't:grievance.step.raise.body',
      't:grievance.step.wait.body',
      't:grievance.step.escalate.body',
    ]);
  });

  it('ships copy for every key it renders', () => {
    for (const key of [
      'grievance.escalationTitle',
      'grievance.escalationWarning',
      'grievance.step.raise.title',
      'grievance.step.wait.body',
      'grievance.step.escalate.body',
    ]) {
      expect(shipped, key).toHaveProperty(key);
    }
  });
});

describe('grievanceTicketFieldCopy', () => {
  // Same field on three surfaces, two hints — kept together so the hints cannot
  // start describing different things.
  it('gives the dropdown and the typed box their own hints under one label', () => {
    expect(grievanceTicketFieldCopy(t)).toEqual({
      label: 't:grievance.field.support_ticket_ref',
      selectHint: 't:grievance.ticketSelectHint',
      refHint: 't:grievance.ticketRefHint',
      placeholder: 't:grievance.ticketNonePlaceholder',
      refPlaceholder: 't:grievance.ticketRefPlaceholder',
    });
  });
});

describe('the published grievance details', () => {
  it('labels the officer in reading order, trimmed, a missing field blank', () => {
    expect(grievanceOfficerDetails(t, { name: ' Asha ', email: null })).toEqual([
      { field: 'name', label: 't:grievance.officerName', value: 'Asha' },
      { field: 'designation', label: 't:grievance.officerDesignation', value: '' },
      { field: 'email', label: 't:grievance.officerEmail', value: '' },
      { field: 'phone', label: 't:grievance.officerPhone', value: '' },
      { field: 'address', label: 't:grievance.officerAddress', value: '' },
    ]);
  });

  it('lists every company field before anything has loaded', () => {
    const rows = companyDetails(t, undefined);
    expect(rows.map((row) => row.field)).toEqual([
      'legal_name',
      'entity_type',
      'registration_no',
      'gstin',
      'registered_address',
      'business_address',
      'support_email',
      'support_phone',
    ]);
    expect(rows.every((row) => row.value === '')).toBe(true);
  });

  it('ships words for every label and status', () => {
    const labels = [
      ...grievanceOfficerDetails(t, null).map((row) => row.label),
      ...companyDetails(t, null).map((row) => row.label),
      ...Object.values(grievanceStatusCopy(t)),
    ];
    expect(labels).toHaveLength(17);
    for (const label of labels) expect(shipped, label).toHaveProperty(label.slice(2));
  });
});

describe('mailCategoryCopy', () => {
  const CATEGORIES = [
    'marketing',
    'notification',
    'service',
    'support',
    'transactional',
    'authentication',
    'billing',
    'legal',
    'internal',
  ];

  it('names and explains all nine categories, each from its own key', () => {
    for (const category of CATEGORIES) {
      expect(mailCategoryCopy(t, category)).toEqual({
        label: `t:mailPreference.categories.${category}.label`,
        description: `t:mailPreference.categories.${category}.description`,
      });
    }
  });

  it('ships copy for every one of them', () => {
    for (const category of CATEGORIES) {
      expect(shipped).toHaveProperty(`mailPreference.categories.${category}.label`);
      expect(shipped).toHaveProperty(`mailPreference.categories.${category}.description`);
    }
  });

  // A tenth category is a server ahead of a client release. The row still
  // lists it under its own name, so the person can still switch it off.
  it('falls back to the category name rather than a raw key it has no copy for', () => {
    expect(mailCategoryCopy(t, 'shipping')).toEqual({ label: 'shipping', description: '' });
  });
});

describe('whatsappCategoryCopy', () => {
  const CATEGORIES = [
    'transactional',
    'billing',
    'account',
    'notification',
    'reminder',
    'feedback',
    'marketing',
    'support',
  ];

  it('names and explains all eight categories, each from its own key', () => {
    for (const category of CATEGORIES) {
      expect(whatsappCategoryCopy(t, category)).toEqual({
        label: `t:whatsappPreference.categories.${category}.label`,
        description: `t:whatsappPreference.categories.${category}.description`,
      });
    }
  });

  it('ships copy for every one of them', () => {
    for (const category of CATEGORIES) {
      expect(shipped).toHaveProperty(`whatsappPreference.categories.${category}.label`);
      expect(shipped).toHaveProperty(`whatsappPreference.categories.${category}.description`);
    }
  });

  it('falls back to the category name rather than a raw key it has no copy for', () => {
    expect(whatsappCategoryCopy(t, 'shipping')).toEqual({ label: 'shipping', description: '' });
  });
});

describe('policyAcceptanceMethodLabel', () => {
  it('names each way an acceptance was given', () => {
    expect(policyAcceptanceMethodLabel(t, 'SIGNUP_FORM')).toBe(
      't:legalAcceptanceLogs.methods.signupForm',
    );
    expect(policyAcceptanceMethodLabel(t, 'GOOGLE_SIGNUP')).toBe(
      't:legalAcceptanceLogs.methods.googleSignup',
    );
    expect(policyAcceptanceMethodLabel(t, 'BRAND_CONSENT')).toBe(
      't:legalAcceptanceLogs.methods.brandConsent',
    );
  });

  // The copy is written from the reader's side, so both spellings of "accepted
  // from inside an account that already existed" read the same.
  it('reads ACCOUNT and LATER as the same words', () => {
    expect(policyAcceptanceMethodLabel(t, 'ACCOUNT')).toBe('t:legalAcceptanceLogs.methods.later');
    expect(policyAcceptanceMethodLabel(t, 'LATER')).toBe('t:legalAcceptanceLogs.methods.later');
  });

  // An audit row must still read for a method wired ahead of a client release.
  it('falls back to the method itself rather than a raw key', () => {
    expect(policyAcceptanceMethodLabel(t, 'IMPORTED')).toBe('IMPORTED');
  });
});

describe('colorThemeName / colorModeName', () => {
  const THEMES = ['violet', 'duncitRed', 'coral', 'saffron', 'emerald', 'teal', 'ocean', 'indigo', 'berry'];

  it('names every colour theme through its own literal key', () => {
    for (const id of THEMES) expect(colorThemeName(t, id)).toBe(`t:ui.colorTheme.${id}`);
  });

  it('ships real English words behind every theme and mode key', () => {
    for (const id of THEMES) expect(shipped[`ui.colorTheme.${id}`], id).toMatch(/^[A-Z][a-z]+( [A-Z][a-z]+)?$/);
    expect(shipped['ui.colorTheme.duncitRed']).toBe('Duncit Red');
    for (const mode of ['light', 'dark', 'system']) expect(shipped[`ui.appearance.${mode}`], mode).toBeTruthy();
  });

  it('names the three modes', () => {
    expect(colorModeName(t, 'light')).toBe('t:ui.appearance.light');
    expect(colorModeName(t, 'dark')).toBe('t:ui.appearance.dark');
    expect(colorModeName(t, 'system')).toBe('t:ui.appearance.system');
  });

  it('shows an unknown theme or mode as given rather than a raw key', () => {
    expect(colorThemeName(t, 'rose')).toBe('rose');
    expect(colorModeName(t, 'sepia')).toBe('sepia');
  });
});

describe('brandSocialName / brandSocialTooltip / brandSocialLinkLabel', () => {
  const PLATFORMS = ['FACEBOOK', 'INSTAGRAM', 'YOUTUBE', 'THREADS', 'X', 'SNAPCHAT', 'LINKEDIN', 'WHATSAPP', 'TELEGRAM', 'PINTEREST'];
  const english = createTranslator({ locale: 'en', fallback: shipped }).t;

  it('names every platform through its own literal key, backed by shipped English', () => {
    for (const platform of PLATFORMS) {
      const key = `ui.brandSocial.platforms.${platform.toLowerCase()}`;
      expect(brandSocialName(t, platform)).toBe(`t:${key}`);
      expect(shipped[key], platform).toBeTruthy();
    }
    expect(brandSocialName(english, 'YOUTUBE')).toBe('YouTube');
    expect(brandSocialName(english, 'X')).toBe('X');
  });

  it('shows an unknown platform as its id rather than a raw key', () => {
    expect(brandSocialName(t, 'MASTODON')).toBe('MASTODON');
  });

  it("keeps Marketing's own hover text, trimmed", () => {
    expect(brandSocialTooltip(english, 'INSTAGRAM', '  Reels every Friday ')).toBe('Reels every Friday');
  });

  it('falls back to "Follow Duncit on <name>" when Marketing left it blank', () => {
    expect(brandSocialTooltip(english, 'THREADS', '')).toBe('Follow Duncit on Threads');
    expect(brandSocialTooltip(english, 'SNAPCHAT', '   ')).toBe('Follow Duncit on Snapchat');
    expect(brandSocialTooltip(english, 'LINKEDIN', null)).toBe('Follow Duncit on LinkedIn');
    expect(brandSocialTooltip(english, 'PINTEREST')).toBe('Follow Duncit on Pinterest');
  });

  it('names the link and says it leaves the page', () => {
    expect(brandSocialLinkLabel(english, 'FACEBOOK')).toBe('Facebook (opens in a new tab)');
  });

  it('titles the row', () => {
    expect(brandSocialTitle(english)).toBe('Follow Duncit');
  });
});
