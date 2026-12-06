// The five Earn with Duncit role pages: /host, /venue, /club-admin, /ecomm and
// /freelancer. This file holds only what is NOT copy (the meeting kind each one
// books, its icons and photo). The words come from Admin > Localization under
// `earnRoles.*`, written out in full below so the shipped-key check can see
// every key the pages use.
import type { SiteTranslate } from '@duncit/brand/site-i18n';
import type { MeetingKind } from '../booking/operations';
import { photo } from './site-config';

export type EarnRoleSlug = 'host' | 'venue' | 'club-admin' | 'ecomm' | 'freelancer';

export interface EarnRolePerk {
  icon: string;
  title: string;
  text: string;
}

export interface EarnRole {
  slug: EarnRoleSlug;
  kind: MeetingKind;
  icon: string;
  image: string;
  metaTitle: string;
  metaDescription: string;
  eyebrow: string;
  headingLead: string;
  headingAccent: string;
  text: string;
  imageAlt: string;
  perks: EarnRolePerk[];
}

const roles = (t: SiteTranslate): Record<EarnRoleSlug, EarnRole> => ({
  host: {
    slug: 'host',
    kind: 'HOST',
    icon: 'fa-user',
    image: photo('34766307', 1200),
    metaTitle: t('earnRoles.roles.host.metaTitle'),
    metaDescription: t('earnRoles.roles.host.metaDescription'),
    eyebrow: t('earnRoles.roles.host.eyebrow'),
    headingLead: t('earnRoles.roles.host.headingLead'),
    headingAccent: t('earnRoles.roles.host.headingAccent'),
    text: t('earnRoles.roles.host.text'),
    imageAlt: t('earnRoles.roles.host.imageAlt'),
    perks: [
      { icon: 'fa-users', title: t('earnRoles.roles.host.perk1Title'), text: t('earnRoles.roles.host.perk1Text') },
      { icon: 'fa-wallet', title: t('earnRoles.roles.host.perk2Title'), text: t('earnRoles.roles.host.perk2Text') },
      { icon: 'fa-mobile-screen', title: t('earnRoles.roles.host.perk3Title'), text: t('earnRoles.roles.host.perk3Text') },
    ],
  },
  venue: {
    slug: 'venue',
    kind: 'VENUE',
    icon: 'fa-building',
    image: photo('2813132', 1200),
    metaTitle: t('earnRoles.roles.venue.metaTitle'),
    metaDescription: t('earnRoles.roles.venue.metaDescription'),
    eyebrow: t('earnRoles.roles.venue.eyebrow'),
    headingLead: t('earnRoles.roles.venue.headingLead'),
    headingAccent: t('earnRoles.roles.venue.headingAccent'),
    text: t('earnRoles.roles.venue.text'),
    imageAlt: t('earnRoles.roles.venue.imageAlt'),
    perks: [
      { icon: 'fa-calendar-check', title: t('earnRoles.roles.venue.perk1Title'), text: t('earnRoles.roles.venue.perk1Text') },
      { icon: 'fa-sliders', title: t('earnRoles.roles.venue.perk2Title'), text: t('earnRoles.roles.venue.perk2Text') },
      { icon: 'fa-heart', title: t('earnRoles.roles.venue.perk3Title'), text: t('earnRoles.roles.venue.perk3Text') },
    ],
  },
  'club-admin': {
    slug: 'club-admin',
    kind: 'CLUB_ADMIN',
    icon: 'fa-people-group',
    image: photo('8111879', 1200),
    metaTitle: t('earnRoles.roles.clubAdmin.metaTitle'),
    metaDescription: t('earnRoles.roles.clubAdmin.metaDescription'),
    eyebrow: t('earnRoles.roles.clubAdmin.eyebrow'),
    headingLead: t('earnRoles.roles.clubAdmin.headingLead'),
    headingAccent: t('earnRoles.roles.clubAdmin.headingAccent'),
    text: t('earnRoles.roles.clubAdmin.text'),
    imageAlt: t('earnRoles.roles.clubAdmin.imageAlt'),
    perks: [
      { icon: 'fa-sack-dollar', title: t('earnRoles.roles.clubAdmin.perk1Title'), text: t('earnRoles.roles.clubAdmin.perk1Text') },
      { icon: 'fa-calendar-days', title: t('earnRoles.roles.clubAdmin.perk2Title'), text: t('earnRoles.roles.clubAdmin.perk2Text') },
      { icon: 'fa-seedling', title: t('earnRoles.roles.clubAdmin.perk3Title'), text: t('earnRoles.roles.clubAdmin.perk3Text') },
    ],
  },
  ecomm: {
    slug: 'ecomm',
    kind: 'ECOMM',
    icon: 'fa-tag',
    image: photo('13013767', 1200),
    metaTitle: t('earnRoles.roles.ecomm.metaTitle'),
    metaDescription: t('earnRoles.roles.ecomm.metaDescription'),
    eyebrow: t('earnRoles.roles.ecomm.eyebrow'),
    headingLead: t('earnRoles.roles.ecomm.headingLead'),
    headingAccent: t('earnRoles.roles.ecomm.headingAccent'),
    text: t('earnRoles.roles.ecomm.text'),
    imageAlt: t('earnRoles.roles.ecomm.imageAlt'),
    perks: [
      { icon: 'fa-store', title: t('earnRoles.roles.ecomm.perk1Title'), text: t('earnRoles.roles.ecomm.perk1Text') },
      { icon: 'fa-bullseye', title: t('earnRoles.roles.ecomm.perk2Title'), text: t('earnRoles.roles.ecomm.perk2Text') },
      { icon: 'fa-truck-fast', title: t('earnRoles.roles.ecomm.perk3Title'), text: t('earnRoles.roles.ecomm.perk3Text') },
    ],
  },
  freelancer: {
    slug: 'freelancer',
    kind: 'FREELANCER',
    icon: 'fa-briefcase',
    image: photo('2608517', 1200),
    metaTitle: t('earnRoles.roles.freelancer.metaTitle'),
    metaDescription: t('earnRoles.roles.freelancer.metaDescription'),
    eyebrow: t('earnRoles.roles.freelancer.eyebrow'),
    headingLead: t('earnRoles.roles.freelancer.headingLead'),
    headingAccent: t('earnRoles.roles.freelancer.headingAccent'),
    text: t('earnRoles.roles.freelancer.text'),
    imageAlt: t('earnRoles.roles.freelancer.imageAlt'),
    perks: [
      { icon: 'fa-bell', title: t('earnRoles.roles.freelancer.perk1Title'), text: t('earnRoles.roles.freelancer.perk1Text') },
      { icon: 'fa-id-badge', title: t('earnRoles.roles.freelancer.perk2Title'), text: t('earnRoles.roles.freelancer.perk2Text') },
      { icon: 'fa-wallet', title: t('earnRoles.roles.freelancer.perk3Title'), text: t('earnRoles.roles.freelancer.perk3Text') },
    ],
  },
});

/** One role page's content, translated. */
export const earnRole = (t: SiteTranslate, slug: EarnRoleSlug): EarnRole => roles(t)[slug];

/** The words every role page shares: the steps, the FAQ and the booking's frame. */
export const earnRolePage = (t: SiteTranslate) => ({
  kicker: t('earnRoles.page.kicker'),
  bookCta: t('earnRoles.page.bookCta'),
  perksHeading: t('earnRoles.page.perksHeading'),
  stepsHeading: t('earnRoles.page.stepsHeading'),
  stepsText: t('earnRoles.page.stepsText'),
  steps: [
    { icon: 'fa-calendar-plus', title: t('earnRoles.page.step1Title'), text: t('earnRoles.page.step1Text') },
    { icon: 'fa-comments', title: t('earnRoles.page.step2Title'), text: t('earnRoles.page.step2Text') },
    { icon: 'fa-rocket', title: t('earnRoles.page.step3Title'), text: t('earnRoles.page.step3Text') },
  ],
  bookingHeading: t('earnRoles.page.bookingHeading'),
  bookingText: t('earnRoles.page.bookingText'),
  faqHeading: t('earnRoles.page.faqHeading'),
  faqs: [
    { question: t('earnRoles.page.faq1Question'), answer: t('earnRoles.page.faq1Answer') },
    { question: t('earnRoles.page.faq2Question'), answer: t('earnRoles.page.faq2Answer') },
    { question: t('earnRoles.page.faq3Question'), answer: t('earnRoles.page.faq3Answer') },
  ],
  allPaths: t('earnRoles.page.allPaths'),
});
