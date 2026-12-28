import type { EarnJourney } from './types';

/**
 * The production partner portal origin — the fallback until an app hands in its
 * own environment's origin with `setPartnerPortalOrigin`.
 */
export const PARTNER_PORTAL_URL = 'https://partners-app.duncit.com';

let partnerPortalOrigin = PARTNER_PORTAL_URL;

/**
 * Points every `partnerPortalUrl` at this environment's partner portal. Each app
 * calls it once the server's `publicClientConfig.partners_url` arrives, so a
 * staging build never sends a partner to production. A blank or non-http value
 * is ignored and the current origin stays.
 */
export function setPartnerPortalOrigin(origin: string | null | undefined): void {
  const trimmed = (origin ?? '').trim().replace(/\/+$/, '');
  if (/^https?:\/\/[^/\s]+$/i.test(trimmed)) partnerPortalOrigin = trimmed;
}

/**
 * The Earn With Duncit journeys, in display order. One definition for
 * mWeb, native and the partner portal: the copy, the role that unlocks each
 * card, the MeetingKind it books and both route shapes.
 */
export const EARN_JOURNEYS: readonly EarnJourney[] = [
  {
    role: 'HOST',
    kind: 'HOST',
    title: 'By hosting a pod',
    description: 'Run meetups and experiences for your community and earn from paid pods.',
    iconKey: 'host',
    surveyPath: '/survey/host',
    nativeRoute: 'BecomeHost',
    // In-app: Host Studio → "Ready to Host More Experiences" → Apply Now.
    cta: {
      label: 'Ready to host more experiences?',
      internalTo: '/host/pods',
      internalRoute: 'HostManage',
    },
  },
  {
    role: 'VENUE_OWNER',
    kind: 'VENUE',
    title: 'By registering your venue',
    description: 'List your space as a Duncit venue and host pods or rent it out.',
    iconKey: 'venue',
    surveyPath: '/survey/venue',
    nativeRoute: 'RegisterVenue',
    cta: {
      label: 'Ready to register another venue?',
      internalTo: '/venues/list',
      internalRoute: 'VenueList',
      partnerPath: '/register-venue/new',
    },
  },
  {
    role: 'ECOMM_MANAGER',
    kind: 'ECOMM',
    title: 'By listing your product',
    description: 'Sell your products to the Duncit community through pods and the shop.',
    iconKey: 'ecomm',
    surveyPath: '/survey/ecomm',
    nativeRoute: 'ListProduct',
    cta: {
      label: 'Ready to add another brand?',
      internalTo: '/products/brands',
      internalRoute: 'BrandList',
      partnerPath: '/ecomm-brand',
    },
  },
  {
    role: 'CLUB_ADMIN',
    kind: 'CLUB_ADMIN',
    title: 'By managing a club',
    description: 'Run a Duncit club and manage its pods and members as a club admin.',
    iconKey: 'club',
    surveyPath: '/survey/club_admin',
    nativeRoute: 'BeClubAdmin',
    cta: {
      label: 'Manage your clubs',
      internalTo: '/clubs/dashboard',
      internalRoute: 'ClubAdminDashboard',
      partnerPath: '/club-admin/dashboard',
    },
  },
  {
    // Self-serve: no survey, no meeting. Saving the freelancer profile grants
    // FREELANCER, which turns this card to Already enabled like the others.
    role: 'FREELANCER',
    kind: 'FREELANCER',
    title: 'As a freelancer',
    description:
      'Photographer, caterer, DJ, decorator or sponsor? Take gig jobs from hosts, venues and brands. Set up in a minute, no meeting needed.',
    iconKey: 'freelancer',
    surveyPath: '/earn/freelancer',
    nativeRoute: 'FreelancerProfile',
    cta: { label: 'Browse gig jobs', internalTo: '/gigs', internalRoute: 'GigJobs' },
  },
];

/** Absolute URL of a partner portal page, for a link that is meant to be shared (a kitchen screen). */
export function partnerPortalUrl(path: string): string {
  return `${partnerPortalOrigin}${path}`;
}

/**
 * Every journey kind, in display order — the "show them all" argument for
 * `EarnJourneyList`'s `kinds`.
 *
 * The prop is REQUIRED rather than defaulted so a surface that wants one
 * journey (the Partners sidebar links straight at "Be a Host") and a surface
 * that wants the whole menu read the same way at the call site.
 */
export const EARN_KINDS: readonly string[] = EARN_JOURNEYS.map((journey) => journey.kind);
