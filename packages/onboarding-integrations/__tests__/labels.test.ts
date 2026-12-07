/**
 * The vocabulary the workspace shows, the masking-safe JSON view, and the
 * documents it sends — every one must parse, because a portal parses its
 * documents when the module loads and one bad brace blanks the whole app.
 */
import { describe, expect, it } from 'vitest';
import { print, type DocumentNode } from 'graphql';
import { ONBOARDING_INTEGRATIONS_BUNDLE } from '@duncit/app-settings';

import * as queries from '../src/queries';
import { fallbackT, ONBOARDING_INTEGRATIONS_FALLBACK_FLAT } from '../src/i18n';
import {
  checkLabel,
  checkStatusLabel,
  deliveryChannelLabel,
  deliveryStatusLabel,
  eventLabel,
  groupLabel,
  kindLabel,
  LOG_KINDS,
  LOG_SOURCES,
  LOG_STATUSES,
  logKindLabel,
  logSourceLabel,
  logStatusLabel,
  prettyJson,
  scopeLabel,
  statusTone,
} from '../src/labels';

const t = fallbackT;

describe('labels', () => {
  it('names every server event and scope from the bundle', () => {
    expect(eventLabel(t, 'onboarding.meeting.booked')).toBe('Meeting booked');
    expect(eventLabel(t, 'onboarding.application.rejected')).toBe('Application rejected');
    expect(scopeLabel(t, 'onboarding:availability:read')).toBe('Read free dates and slots');
    expect(scopeLabel(t, 'onboarding:meeting:write')).toBe('Book, reschedule, cancel and check meetings');
  });

  it('shows a value this build has no copy for as it is, never a raw key', () => {
    expect(eventLabel(t, 'onboarding.something.new')).toBe('onboarding.something.new');
    expect(scopeLabel(t, 'onboarding:future:write')).toBe('onboarding:future:write');
    expect(kindLabel(t, 'SMS')).toBe('SMS');
    expect(logKindLabel(t, 'NEW_KIND')).toBe('NEW_KIND');
  });

  it('names kinds, groups, deliveries, checks and log values', () => {
    expect(kindLabel(t, 'OPENWA')).toBe('OpenWA (WhatsApp)');
    expect(groupLabel(t, 'AVAILABILITY')).toBe('Availability');
    expect(deliveryStatusLabel(t, 'DEAD')).toBe('Gave up');
    expect(deliveryChannelLabel(t, 'WEBHOOK')).toBe('Callback');
    expect(checkLabel(t, 'openwa_account')).toBe('OpenWA number');
    expect(checkStatusLabel(t, 'WARN')).toBe('Warning');
    // Every value the server can log has its own copy ("API" reads the same in English, so check the key).
    const has = (key: string) => key in ONBOARDING_INTEGRATIONS_FALLBACK_FLAT;
    for (const kind of LOG_KINDS) expect(has(`onboardingIntegrations.logs.kinds.${kind}`)).toBe(true);
    for (const status of LOG_STATUSES) expect(has(`onboardingIntegrations.logs.statuses.${status}`)).toBe(true);
    for (const source of LOG_SOURCES) expect(has(`onboardingIntegrations.logs.sources.${source}`)).toBe(true);
    expect(logKindLabel(t, 'WHATSAPP_OUT')).toBe('WhatsApp out');
    expect(logStatusLabel(t, 'RETRYING')).toBe('Retrying');
    expect(logSourceLabel(t, 'WEBSITE')).toBe('Website');
  });

  it('colours success green, failures red, retries amber, the rest neutral', () => {
    expect(statusTone('SUCCESS')).toBe('success');
    expect(statusTone('PASS')).toBe('success');
    for (const status of ['FAILED', 'FAIL', 'DEAD']) expect(statusTone(status)).toBe('error');
    for (const status of ['PENDING', 'RETRYING', 'WARN']) expect(statusTone(status)).toBe('warning');
    expect(statusTone('SKIPPED')).toBe('default');
    // An inherited property name is not a status.
    expect(statusTone('toString')).toBe('default');
  });

  it('pretty-prints JSON and leaves anything else as it is', () => {
    expect(prettyJson('{"a":1}')).toBe('{\n  "a": 1\n}');
    expect(prettyJson('not json')).toBe('not json');
    expect(prettyJson('')).toBe('');
    expect(prettyJson(null)).toBe('');
  });
});

describe('copy', () => {
  it('fills single-brace placeholders and keeps every value a non-empty string', () => {
    expect(t('onboardingIntegrations.api.ok', { vars: { ms: 12 } })).toBe('Answered in 12 ms');
    const values = Object.values(ONBOARDING_INTEGRATIONS_FALLBACK_FLAT);
    expect(values.length).toBeGreaterThan(150);
    for (const value of values) {
      expect(value.trim()).not.toBe('');
      // `{{x}}` would render as `{value}` with this translator.
      expect(value).not.toMatch(/\{\{\w+\}\}/);
    }
    expect(Object.keys(ONBOARDING_INTEGRATIONS_BUNDLE)).toEqual(['onboardingIntegrations']);
  });
});

describe('documents', () => {
  it('every query and mutation is a parsed GraphQL document with one operation', () => {
    const documents = Object.values(queries) as DocumentNode[];
    expect(documents.length).toBe(19);
    for (const document of documents) {
      expect(document.kind).toBe('Document');
      expect(document.definitions).toHaveLength(1);
      expect(print(document)).not.toContain('${');
    }
  });

  it('never asks the server for a raw key or a signing secret except where it is shown once', () => {
    const printed = Object.entries(queries).map(([name, document]) => [name, print(document as DocumentNode)] as const);
    const withKey = printed.filter(([, text]) => /\braw_key\b/.test(text)).map(([name]) => name);
    const withSecret = printed.filter(([, text]) => /\bsecret\b/.test(text)).map(([name]) => name);
    expect(withKey.sort()).toEqual(['CREATE_ONBOARDING_API_CLIENT', 'ROTATE_ONBOARDING_API_KEY']);
    expect(withSecret).toEqual(['SAVE_ONBOARDING_CALLBACK_HOOK']);
  });
});
