/**
 * "Set an onboarding meeting with us": the five roles a visitor can book an
 * onboarding call for, each pointing at its Earn with Duncit role page's
 * booking section (`/venue/#book` …).
 *
 * Framework-free, so the Astro sites (OnboardingMeeting.astro) and the React
 * e-commerce store build the same links from one place. The copy is read
 * through the caller's translator, written out as literal keys so the
 * shipped-key check can see every one.
 */
export type OnboardingRoleSlug = 'venue' | 'host' | 'club-admin' | 'ecomm' | 'freelancer';

export interface OnboardingRole {
  slug: OnboardingRoleSlug;
  /** A Font Awesome solid glyph (the Astro sites); the store maps `slug` to its own icon set. */
  icon: string;
  title: string;
  text: string;
  href: string;
}

/** The id of the booking section on every Earn with Duncit role page. */
export const ONBOARDING_BOOK_ANCHOR = 'book';

const stripTrailingSlashes = (url: string): string => {
  let end = url.length;
  while (end > 0 && url[end - 1] === '/') end -= 1;
  return url.slice(0, end);
};

/**
 * The booking link for one role. With no base (or a blank one) the link is
 * relative, for Earn with Duncit's own pages. The slash before `#book` is
 * always kept: the role pages are served as folders, and the slash-less form
 * answers with a redirect that loses the host.
 */
export function onboardingBookingHref(slug: OnboardingRoleSlug, earnwithUrl = ''): string {
  const base = stripTrailingSlashes(earnwithUrl.trim());
  return `${base}/${slug}/#${ONBOARDING_BOOK_ANCHOR}`;
}

type Translate = (key: string) => string;

/** The five roles in the order every site shows them, translated, with their booking links. */
export function onboardingMeetingRoles(t: Translate, earnwithUrl = ''): OnboardingRole[] {
  const link = (slug: OnboardingRoleSlug) => onboardingBookingHref(slug, earnwithUrl);
  return [
    { slug: 'venue', icon: 'fa-store', title: t('onboardingMeeting.roles.venue.title'), text: t('onboardingMeeting.roles.venue.text'), href: link('venue') },
    { slug: 'host', icon: 'fa-microphone-lines', title: t('onboardingMeeting.roles.host.title'), text: t('onboardingMeeting.roles.host.text'), href: link('host') },
    {
      slug: 'club-admin',
      icon: 'fa-people-group',
      title: t('onboardingMeeting.roles.clubAdmin.title'),
      text: t('onboardingMeeting.roles.clubAdmin.text'),
      href: link('club-admin'),
    },
    { slug: 'ecomm', icon: 'fa-bag-shopping', title: t('onboardingMeeting.roles.ecomm.title'), text: t('onboardingMeeting.roles.ecomm.text'), href: link('ecomm') },
    {
      slug: 'freelancer',
      icon: 'fa-briefcase',
      title: t('onboardingMeeting.roles.freelancer.title'),
      text: t('onboardingMeeting.roles.freelancer.text'),
      href: link('freelancer'),
    },
  ];
}

/** The section's own words: heading, intro, the reassurance points and the card button. */
export function onboardingMeetingCopy(t: Translate) {
  return {
    eyebrow: t('onboardingMeeting.eyebrow'),
    heading: t('onboardingMeeting.heading'),
    text: t('onboardingMeeting.text'),
    points: [t('onboardingMeeting.pointDuration'), t('onboardingMeeting.pointFree'), t('onboardingMeeting.pointSlot')],
    listLabel: t('onboardingMeeting.listLabel'),
    cta: t('onboardingMeeting.cta'),
  };
}
