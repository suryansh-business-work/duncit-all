/**
 * Per-app configuration for the Duncit Onboarding console. Reusable configuration only —
 * no dynamic business data. `requiredRoles` is overridable via `VITE_REQUIRED_ROLES`.
 */
import { parseEnvRoles, type AppConfig } from '@duncit/shell';

export const appConfig = {
  key: 'onboarding',
  name: 'Onboarding',
  fullName: 'Duncit Onboarding',
  tagline: 'Manage onboarding journeys, verification and approvals.',
  taglineKey: 'shell.portal.onboarding.tagline',
  promoTitle: 'Onboard with ease',
  promoTitleKey: 'shell.portal.onboarding.promoTitle',
  promoText: 'Welcome, verify and activate new members and partners.',
  promoTextKey: 'shell.portal.onboarding.promoText',
  portalLabel: 'Onboarding Portal',
  loginImage:
    import.meta.env.VITE_LOGIN_IMAGE ||
    'https://images.pexels.com/photos/7857197/pexels-photo-7857197.jpeg',
  requiredRoles: parseEnvRoles(import.meta.env.VITE_REQUIRED_ROLES, ['ONBOARDING_MANAGER']),
  tokenKey: 'onboarding_token',
  colorModeKey: 'onboarding_color_mode',
  accent: { light: '#a5b4fc', main: '#6366f1', hover: '#4f46e5', active: '#4338ca' },
  nav: [
    { label: 'Dashboard', labelKey: 'shell.nav.dashboard', to: '/', icon: 'dashboard' },
    {
      label: 'Surveys', labelKey: 'shell.nav.surveys',
      icon: 'survey',
      children: [
        { label: 'Survey Dashboard', labelKey: 'shell.nav.surveyDashboard', to: '/surveys/dashboard', icon: 'insights' },
        { label: 'Internal Surveys', labelKey: 'shell.nav.internalSurveys', to: '/surveys', icon: 'survey' },
        { label: 'External Surveys', labelKey: 'shell.nav.externalSurveys', to: '/surveys/external', icon: 'link' },
        { label: 'Survey Logs', labelKey: 'shell.nav.surveyLogs', to: '/surveys/logs/external', icon: 'timeline' },
        { label: 'Slack Alerts', labelKey: 'shell.nav.slackAlerts', to: '/surveys/slack-alerts', icon: 'notifications' },
      ],
    },
    {
      label: 'Meeting Schedule', labelKey: 'shell.nav.meetingSchedule',
      icon: 'calendar',
      children: [
        { label: 'Calendar', labelKey: 'shell.nav.calendar', to: '/meetings/calendar', icon: 'calendar' },
        { label: 'Venue Meetings', labelKey: 'shell.nav.venueMeetings', to: '/meetings/venue', icon: 'storefront' },
        { label: 'Host Meetings', labelKey: 'shell.nav.hostMeetings', to: '/meetings/host', icon: 'people' },
        { label: 'E-Commerce Brand Meetings', labelKey: 'shell.nav.eCommerceBrandMeetings', to: '/meetings/ecomm', icon: 'inventory' },
        { label: 'Club Admin Meetings', labelKey: 'shell.nav.clubAdminMeetings', to: '/meetings/club_admin', icon: 'groups' },
        { label: 'Freelancer Meetings', labelKey: 'shell.nav.freelancerMeetings', to: '/meetings/freelancer', icon: 'work' },
        { label: 'Meeting Availability', labelKey: 'shell.nav.meetingAvailability', to: '/meetings/availability', icon: 'settings' },
      ],
    },
    {
      label: 'Onboarding', labelKey: 'shell.nav.onboarding',
      icon: 'people',
      children: [
        { label: 'Host Additional Requests', labelKey: 'shell.nav.hostAdditionalRequests', to: '/host-requests', icon: 'host-request' },
        { label: 'Onboarded Hosts', labelKey: 'shell.nav.onboardedHosts', to: '/hosts', icon: 'people' },
        { label: 'Onboarded Venues', labelKey: 'shell.nav.onboardedVenues', to: '/venues', icon: 'storefront' },
        { label: 'Onboarded E-Commerce Brands', labelKey: 'shell.nav.onboardedECommerceBrands', to: '/ecomm-brands', icon: 'inventory' },
        { label: 'Onboarded Club Admins', labelKey: 'shell.nav.onboardedClubAdmins', to: '/club-admins', icon: 'groups' },
      ],
    },
    { label: 'Onboarding Note Taker', labelKey: 'shell.nav.onboardingNoteTaker', to: '/notetaker', icon: 'hearing' },
    { label: 'Strategic Onboarding', labelKey: 'shell.nav.strategicOnboarding', to: '/strategic-onboarding', icon: 'handshake' },
    { label: 'External Lead Discovery', labelKey: 'shell.nav.externalLeadDiscovery', to: '/external-lead-discovery', icon: 'ai' },
    {
      label: 'Verification', labelKey: 'shell.nav.verification',
      icon: 'verified-user',
      children: [
        { label: 'Logs', labelKey: 'shell.nav.logs', to: '/verification/logs', icon: 'timeline' },
        { label: 'Settings', labelKey: 'shell.nav.settings', to: '/verification/settings', icon: 'settings' },
      ],
    },
    { label: 'Onboarding Questions', labelKey: 'shell.nav.onboardingQuestions', to: '/onboarding-questions', icon: 'quiz' },
    { label: 'Earn with Duncit', labelKey: 'shell.nav.earnWithDuncit', to: '/earn-config', icon: 'volunteer-activism' },
    { label: 'Integration Logs', labelKey: 'shell.nav.integrationLogs', to: '/integration-logs', icon: 'hub' },
    { label: 'APIs & Integrations', labelKey: 'shell.nav.apisIntegrations', to: '/settings/integrations', icon: 'code' },
    { label: 'Settings', labelKey: 'shell.nav.settings', to: '/settings', icon: 'settings' },
  ],
  modules: [],
} satisfies AppConfig;
