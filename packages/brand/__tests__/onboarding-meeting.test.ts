import { describe, expect, it } from 'vitest';
import {
  ONBOARDING_BOOK_ANCHOR,
  onboardingBookingHref,
  onboardingMeetingCopy,
  onboardingMeetingRoles,
  type OnboardingRoleSlug,
} from '../src/onboarding-meeting';
import { siteT } from '../src/site-i18n';

/** Answers the key itself, so each field shows which key it read. */
const keyT = (key: string) => key;

const SLUGS: OnboardingRoleSlug[] = ['venue', 'host', 'club-admin', 'ecomm', 'freelancer'];

describe('onboardingBookingHref', () => {
  it.each(SLUGS)('links %s to its role page booking section, keeping the slash before #book', (slug) => {
    expect(onboardingBookingHref(slug, 'https://earnwith.duncit.com')).toBe(`https://earnwith.duncit.com/${slug}/#book`);
  });

  it('drops every trailing slash on the base instead of doubling it', () => {
    expect(onboardingBookingHref('host', 'https://earnwith.duncit.com/')).toBe('https://earnwith.duncit.com/host/#book');
    expect(onboardingBookingHref('host', 'https://earnwith.duncit.com///')).toBe('https://earnwith.duncit.com/host/#book');
  });

  it('keeps a port and trims surrounding spaces on the base', () => {
    expect(onboardingBookingHref('venue', '  http://localhost:2025/ ')).toBe('http://localhost:2025/venue/#book');
  });

  it('answers a relative link with no base, a blank base or a bare slash', () => {
    expect(onboardingBookingHref('club-admin')).toBe('/club-admin/#book');
    expect(onboardingBookingHref('club-admin', '')).toBe('/club-admin/#book');
    expect(onboardingBookingHref('club-admin', '   ')).toBe('/club-admin/#book');
    expect(onboardingBookingHref('club-admin', '/')).toBe('/club-admin/#book');
  });

  it('targets the booking anchor every role page uses', () => {
    expect(ONBOARDING_BOOK_ANCHOR).toBe('book');
    expect(onboardingBookingHref('ecomm')).toMatch(/\/#book$/);
  });
});

describe('onboardingMeetingRoles', () => {
  it('lists Venue, Host, Club Admin, Brand and Freelancer in that order, each with its own copy', () => {
    const roles = onboardingMeetingRoles(keyT, 'https://earnwith.duncit.com');

    expect(roles.map((role) => role.slug)).toEqual(SLUGS);
    expect(roles.map((role) => role.title)).toEqual([
      'onboardingMeeting.roles.venue.title',
      'onboardingMeeting.roles.host.title',
      'onboardingMeeting.roles.clubAdmin.title',
      'onboardingMeeting.roles.ecomm.title',
      'onboardingMeeting.roles.freelancer.title',
    ]);
    expect(roles.map((role) => role.text)).toEqual(roles.map((role) => role.title.replace(/title$/, 'text')));
  });

  it('builds every link from the given base', () => {
    const hrefs = onboardingMeetingRoles(keyT, 'https://staging.earnwith.duncit.com/').map((role) => role.href);
    expect(hrefs).toEqual(SLUGS.map((slug) => `https://staging.earnwith.duncit.com/${slug}/#book`));
  });

  it('builds relative links on Earn with Duncit itself', () => {
    expect(onboardingMeetingRoles(keyT).map((role) => role.href)).toEqual(SLUGS.map((slug) => `/${slug}/#book`));
  });

  it('gives every role a distinct Font Awesome glyph', () => {
    const icons = onboardingMeetingRoles(keyT).map((role) => role.icon);
    expect(icons.every((icon) => /^fa-[a-z-]+$/.test(icon))).toBe(true);
    expect(new Set(icons).size).toBe(icons.length);
  });

  it('reads real shipped copy, never a raw key, through the bundled translator', () => {
    const roles = onboardingMeetingRoles(siteT);
    expect(roles.map((role) => role.title)).toEqual(['Venue', 'Host', 'Club Admin', 'Brand', 'Freelancer']);
    for (const role of roles) expect(role.text).not.toMatch(/^onboardingMeeting\./);
  });
});

describe('onboardingMeetingCopy', () => {
  it('reads the section words from the onboardingMeeting keys', () => {
    expect(onboardingMeetingCopy(keyT)).toEqual({
      eyebrow: 'onboardingMeeting.eyebrow',
      heading: 'onboardingMeeting.heading',
      text: 'onboardingMeeting.text',
      points: ['onboardingMeeting.pointDuration', 'onboardingMeeting.pointFree', 'onboardingMeeting.pointSlot'],
      listLabel: 'onboardingMeeting.listLabel',
      cta: 'onboardingMeeting.cta',
    });
  });

  it('resolves to the shipped heading', () => {
    expect(onboardingMeetingCopy(siteT).heading).toBe('Set an onboarding meeting with us');
  });
});
