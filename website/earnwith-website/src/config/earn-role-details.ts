// The deeper sections of each Earn with Duncit role page: who it is for, what
// to have ready, the app tools, how earnings work and the role's own questions.
// Like earn-roles.ts, only icons live here; every word comes from
// `earnRoles.roles.*` in Admin > Localization, written out in full so the
// shipped-key check can see each key.
import type { SiteTranslate } from '@duncit/brand/site-i18n';
import type { EarnRoleSlug } from './earn-roles';

export interface EarnRoleTool {
  icon: string;
  title: string;
  text: string;
}

export interface EarnRoleFaq {
  question: string;
  answer: string;
}

export interface EarnRoleDetails {
  audience: string[];
  needs: string[];
  tools: EarnRoleTool[];
  earningsText: string;
  earningsPoints: string[];
  faqs: EarnRoleFaq[];
}

const details = (t: SiteTranslate): Record<EarnRoleSlug, EarnRoleDetails> => ({
  host: {
    audience: [t('earnRoles.roles.host.audience1'), t('earnRoles.roles.host.audience2'), t('earnRoles.roles.host.audience3'), t('earnRoles.roles.host.audience4')],
    needs: [t('earnRoles.roles.host.need1'), t('earnRoles.roles.host.need2'), t('earnRoles.roles.host.need3'), t('earnRoles.roles.host.need4')],
    tools: [
      { icon: 'fa-calendar-plus', title: t('earnRoles.roles.host.tool1Title'), text: t('earnRoles.roles.host.tool1Text') },
      { icon: 'fa-map-location-dot', title: t('earnRoles.roles.host.tool2Title'), text: t('earnRoles.roles.host.tool2Text') },
      { icon: 'fa-clipboard-check', title: t('earnRoles.roles.host.tool3Title'), text: t('earnRoles.roles.host.tool3Text') },
      { icon: 'fa-chart-line', title: t('earnRoles.roles.host.tool4Title'), text: t('earnRoles.roles.host.tool4Text') },
    ],
    earningsText: t('earnRoles.roles.host.earningsText'),
    earningsPoints: [t('earnRoles.roles.host.earningsPoint1'), t('earnRoles.roles.host.earningsPoint2'), t('earnRoles.roles.host.earningsPoint3')],
    faqs: [
      { question: t('earnRoles.roles.host.faq1Question'), answer: t('earnRoles.roles.host.faq1Answer') },
      { question: t('earnRoles.roles.host.faq2Question'), answer: t('earnRoles.roles.host.faq2Answer') },
      { question: t('earnRoles.roles.host.faq3Question'), answer: t('earnRoles.roles.host.faq3Answer') },
    ],
  },
  venue: {
    audience: [t('earnRoles.roles.venue.audience1'), t('earnRoles.roles.venue.audience2'), t('earnRoles.roles.venue.audience3'), t('earnRoles.roles.venue.audience4')],
    needs: [t('earnRoles.roles.venue.need1'), t('earnRoles.roles.venue.need2'), t('earnRoles.roles.venue.need3'), t('earnRoles.roles.venue.need4')],
    tools: [
      { icon: 'fa-clock', title: t('earnRoles.roles.venue.tool1Title'), text: t('earnRoles.roles.venue.tool1Text') },
      { icon: 'fa-sliders', title: t('earnRoles.roles.venue.tool2Title'), text: t('earnRoles.roles.venue.tool2Text') },
      { icon: 'fa-bell', title: t('earnRoles.roles.venue.tool3Title'), text: t('earnRoles.roles.venue.tool3Text') },
      { icon: 'fa-store', title: t('earnRoles.roles.venue.tool4Title'), text: t('earnRoles.roles.venue.tool4Text') },
    ],
    earningsText: t('earnRoles.roles.venue.earningsText'),
    earningsPoints: [t('earnRoles.roles.venue.earningsPoint1'), t('earnRoles.roles.venue.earningsPoint2'), t('earnRoles.roles.venue.earningsPoint3')],
    faqs: [
      { question: t('earnRoles.roles.venue.faq1Question'), answer: t('earnRoles.roles.venue.faq1Answer') },
      { question: t('earnRoles.roles.venue.faq2Question'), answer: t('earnRoles.roles.venue.faq2Answer') },
      { question: t('earnRoles.roles.venue.faq3Question'), answer: t('earnRoles.roles.venue.faq3Answer') },
    ],
  },
  'club-admin': {
    audience: [
      t('earnRoles.roles.clubAdmin.audience1'),
      t('earnRoles.roles.clubAdmin.audience2'),
      t('earnRoles.roles.clubAdmin.audience3'),
      t('earnRoles.roles.clubAdmin.audience4'),
    ],
    needs: [t('earnRoles.roles.clubAdmin.need1'), t('earnRoles.roles.clubAdmin.need2'), t('earnRoles.roles.clubAdmin.need3'), t('earnRoles.roles.clubAdmin.need4')],
    tools: [
      { icon: 'fa-users', title: t('earnRoles.roles.clubAdmin.tool1Title'), text: t('earnRoles.roles.clubAdmin.tool1Text') },
      { icon: 'fa-calendar-days', title: t('earnRoles.roles.clubAdmin.tool2Title'), text: t('earnRoles.roles.clubAdmin.tool2Text') },
      { icon: 'fa-comments', title: t('earnRoles.roles.clubAdmin.tool3Title'), text: t('earnRoles.roles.clubAdmin.tool3Text') },
      { icon: 'fa-wallet', title: t('earnRoles.roles.clubAdmin.tool4Title'), text: t('earnRoles.roles.clubAdmin.tool4Text') },
    ],
    earningsText: t('earnRoles.roles.clubAdmin.earningsText'),
    earningsPoints: [t('earnRoles.roles.clubAdmin.earningsPoint1'), t('earnRoles.roles.clubAdmin.earningsPoint2'), t('earnRoles.roles.clubAdmin.earningsPoint3')],
    faqs: [
      { question: t('earnRoles.roles.clubAdmin.faq1Question'), answer: t('earnRoles.roles.clubAdmin.faq1Answer') },
      { question: t('earnRoles.roles.clubAdmin.faq2Question'), answer: t('earnRoles.roles.clubAdmin.faq2Answer') },
      { question: t('earnRoles.roles.clubAdmin.faq3Question'), answer: t('earnRoles.roles.clubAdmin.faq3Answer') },
    ],
  },
  ecomm: {
    audience: [t('earnRoles.roles.ecomm.audience1'), t('earnRoles.roles.ecomm.audience2'), t('earnRoles.roles.ecomm.audience3'), t('earnRoles.roles.ecomm.audience4')],
    needs: [t('earnRoles.roles.ecomm.need1'), t('earnRoles.roles.ecomm.need2'), t('earnRoles.roles.ecomm.need3'), t('earnRoles.roles.ecomm.need4')],
    tools: [
      { icon: 'fa-boxes-stacked', title: t('earnRoles.roles.ecomm.tool1Title'), text: t('earnRoles.roles.ecomm.tool1Text') },
      { icon: 'fa-receipt', title: t('earnRoles.roles.ecomm.tool2Title'), text: t('earnRoles.roles.ecomm.tool2Text') },
      { icon: 'fa-bullseye', title: t('earnRoles.roles.ecomm.tool3Title'), text: t('earnRoles.roles.ecomm.tool3Text') },
      { icon: 'fa-wallet', title: t('earnRoles.roles.ecomm.tool4Title'), text: t('earnRoles.roles.ecomm.tool4Text') },
    ],
    earningsText: t('earnRoles.roles.ecomm.earningsText'),
    earningsPoints: [t('earnRoles.roles.ecomm.earningsPoint1'), t('earnRoles.roles.ecomm.earningsPoint2'), t('earnRoles.roles.ecomm.earningsPoint3')],
    faqs: [
      { question: t('earnRoles.roles.ecomm.faq1Question'), answer: t('earnRoles.roles.ecomm.faq1Answer') },
      { question: t('earnRoles.roles.ecomm.faq2Question'), answer: t('earnRoles.roles.ecomm.faq2Answer') },
      { question: t('earnRoles.roles.ecomm.faq3Question'), answer: t('earnRoles.roles.ecomm.faq3Answer') },
    ],
  },
  freelancer: {
    audience: [
      t('earnRoles.roles.freelancer.audience1'),
      t('earnRoles.roles.freelancer.audience2'),
      t('earnRoles.roles.freelancer.audience3'),
      t('earnRoles.roles.freelancer.audience4'),
    ],
    needs: [t('earnRoles.roles.freelancer.need1'), t('earnRoles.roles.freelancer.need2'), t('earnRoles.roles.freelancer.need3'), t('earnRoles.roles.freelancer.need4')],
    tools: [
      { icon: 'fa-id-badge', title: t('earnRoles.roles.freelancer.tool1Title'), text: t('earnRoles.roles.freelancer.tool1Text') },
      { icon: 'fa-bell', title: t('earnRoles.roles.freelancer.tool2Title'), text: t('earnRoles.roles.freelancer.tool2Text') },
      { icon: 'fa-handshake', title: t('earnRoles.roles.freelancer.tool3Title'), text: t('earnRoles.roles.freelancer.tool3Text') },
      { icon: 'fa-wallet', title: t('earnRoles.roles.freelancer.tool4Title'), text: t('earnRoles.roles.freelancer.tool4Text') },
    ],
    earningsText: t('earnRoles.roles.freelancer.earningsText'),
    earningsPoints: [t('earnRoles.roles.freelancer.earningsPoint1'), t('earnRoles.roles.freelancer.earningsPoint2'), t('earnRoles.roles.freelancer.earningsPoint3')],
    faqs: [
      { question: t('earnRoles.roles.freelancer.faq1Question'), answer: t('earnRoles.roles.freelancer.faq1Answer') },
      { question: t('earnRoles.roles.freelancer.faq2Question'), answer: t('earnRoles.roles.freelancer.faq2Answer') },
      { question: t('earnRoles.roles.freelancer.faq3Question'), answer: t('earnRoles.roles.freelancer.faq3Answer') },
    ],
  },
});

/** One role page's deeper sections, translated. */
export const earnRoleDetails = (t: SiteTranslate, slug: EarnRoleSlug): EarnRoleDetails => details(t)[slug];

/** The headings those sections share, and the four steps after the call. */
export const earnRoleDetailsPage = (t: SiteTranslate) => ({
  audienceHeading: t('earnRoles.page.audienceHeading'),
  needsHeading: t('earnRoles.page.needsHeading'),
  needsText: t('earnRoles.page.needsText'),
  toolsHeading: t('earnRoles.page.toolsHeading'),
  toolsText: t('earnRoles.page.toolsText'),
  earningsHeading: t('earnRoles.page.earningsHeading'),
  earningsNote: t('earnRoles.page.earningsNote'),
  afterHeading: t('earnRoles.page.afterHeading'),
  afterText: t('earnRoles.page.afterText'),
  after: [
    { icon: 'fa-magnifying-glass', title: t('earnRoles.page.after1Title'), text: t('earnRoles.page.after1Text') },
    { icon: 'fa-mobile-screen', title: t('earnRoles.page.after2Title'), text: t('earnRoles.page.after2Text') },
    { icon: 'fa-rocket', title: t('earnRoles.page.after3Title'), text: t('earnRoles.page.after3Text') },
    { icon: 'fa-wallet', title: t('earnRoles.page.after4Title'), text: t('earnRoles.page.after4Text') },
  ],
});
