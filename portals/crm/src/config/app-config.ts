import { parseEnvRoles, type AppConfig } from '@duncit/shell';
import { CRM_COLOR_THEMES } from './colorThemes';

/**
 * Per-app configuration. Single source of truth for the shared shell
 * (layout, login gating, theme accent, nav). Reusable configuration only.
 * `requiredRoles` is overridable via `VITE_REQUIRED_ROLES`.
 */
export const appConfig = {
  key: 'crm',
  name: 'CRM',
  fullName: 'Duncit CRM',
  tagline: 'Capture, qualify and convert venue and host leads.',
  taglineKey: 'shell.portal.crm.tagline',
  promoTitle: "Know every customer",
  promoTitleKey: 'shell.portal.crm.promoTitle',
  promoText: "Leads, contacts and conversations — unified. Sign in to dive in.",
  promoTextKey: 'shell.portal.crm.promoText',
  portalLabel: 'CRM Portal',
  loginImage:
    import.meta.env.VITE_LOGIN_IMAGE ||
    'https://images.pexels.com/photos/7658434/pexels-photo-7658434.jpeg',
  requiredRoles: parseEnvRoles(import.meta.env.VITE_REQUIRED_ROLES, ['CRM_MANAGER']),
  tokenKey: 'crm_token',
  colorModeKey: 'crm_color_mode',
  // The same colour themes the Duncit CRM app offers; the accent follows the one picked.
  colorThemes: CRM_COLOR_THEMES,
  nav: [
    { label: 'Dashboard', labelKey: 'shell.nav.dashboard', to: '/', icon: 'dashboard' },
    {
      label: 'Leads', labelKey: 'shell.nav.leads',
      icon: 'groups',
      children: [
        { label: 'Venue Leads', labelKey: 'shell.nav.venueLeads', to: '/venue-leads', icon: 'location' },
        { label: 'Host Leads', labelKey: 'shell.nav.hostLeads', to: '/host-leads', icon: 'groups' },
        { label: 'Ecomm Leads', labelKey: 'shell.nav.ecommLeads', to: '/ecomm-leads', icon: 'inventory' },
        { label: 'Creators Leads', labelKey: 'shell.nav.creatorLeads', to: '/creator-leads', icon: 'campaign' },
        { label: 'Community Leads', labelKey: 'shell.nav.communityLeads', to: '/community-leads', icon: 'community' },
        { label: 'Lead Research', labelKey: 'shell.nav.leadResearch', to: '/lead-research', icon: 'personSearch' },
        { label: 'Quality Analytics', labelKey: 'shell.nav.leadQualityAnalytics', to: '/lead-quality/analytics', icon: 'insights' },
        { label: 'Leads Dashboard', labelKey: 'shell.nav.leadsDashboard', to: '/leads-dashboard', icon: 'dashboard' },
        { label: 'CRM Leads Funnel', labelKey: 'shell.nav.leadsFunnel', to: '/leads-funnel', icon: 'funnel' },
        {
          label: 'Settings', labelKey: 'shell.nav.leadsSettings',
          icon: 'settings',
          children: [
            { label: 'Lead Quality Score', labelKey: 'shell.nav.leadQualityScore', to: '/settings/lead-quality', icon: 'tune' },
            { label: 'Lead Stages', labelKey: 'shell.nav.leadStages', to: '/settings/lead-stages', icon: 'timeline' },
          ],
        },
        {
          label: 'User Leads', labelKey: 'shell.nav.userLeads',
          icon: 'user-search',
          children: [{ label: 'WhatsApp Leads', labelKey: 'shell.nav.whatsappLeads', to: '/user-leads', icon: 'whatsapp' }],
        },
      ],
    },
    {
      label: 'Tools', labelKey: 'shell.nav.tools',
      icon: 'tools',
      children: [
        { label: 'WhatsApp Lead Generator', labelKey: 'shell.nav.whatsappLeadGenerator', to: '/tools/whatsapp', icon: 'whatsapp' },
        { label: 'WhatsApp Groups', labelKey: 'shell.nav.whatsappGroups', to: '/tools/whatsapp-groups', icon: 'whatsapp' },
        { label: 'Email Verifier', labelKey: 'shell.nav.emailVerifier', to: '/tools/email-verifier', icon: 'markEmailRead' },
        { label: 'Move leads', labelKey: 'shell.nav.moveLeads', to: '/tools/move-leads', icon: 'compare' },
      ],
    },
    { label: 'Reminders', labelKey: 'shell.nav.reminders', to: '/reminders', icon: 'calendar' },
    { label: 'CRM Note Taker', labelKey: 'shell.nav.crmNoteTaker', to: '/notetaker', icon: 'hearing' },
    {
      label: 'Data', labelKey: 'shell.nav.data',
      icon: 'analytics',
      children: [
        { label: 'Services Offered', labelKey: 'shell.nav.servicesOffered', to: '/data/services-offered', icon: 'contacts' },
        {
          label: 'Venues', labelKey: 'shell.nav.venues',
          icon: 'location',
          children: [
            { label: 'Amenities management', labelKey: 'shell.nav.amenitiesManagement', to: '/data/venues/amenities', icon: 'analytics' },
            { label: 'Event Suitability management', labelKey: 'shell.nav.eventSuitabilityManagement', to: '/data/venues/event-suitability', icon: 'analytics' },
          ],
        },
      ],
    },
    {
      label: 'Email Templates', labelKey: 'shell.nav.emailTemplates',
      icon: 'email',
      children: [
        { label: 'Templates', labelKey: 'shell.nav.templates', to: '/email-templates', icon: 'email' },
        { label: 'Settings', labelKey: 'shell.nav.emailTemplateSettings', to: '/email-templates/settings', icon: 'settings' },
      ],
    },
    {
      label: 'AI Call Prompts', labelKey: 'shell.nav.aiCallPrompts',
      icon: 'ai',
      children: [
        { label: 'Static Content', labelKey: 'shell.nav.staticContent', to: '/call-prompts', icon: 'phone' },
        { label: 'Dynamic Content', labelKey: 'crm.callWorkflow.nav', to: '/call-workflows', icon: 'accountTree' },
      ],
    },
    {
      label: 'Settings', labelKey: 'shell.nav.settings',
      icon: 'analytics',
      children: [
        { label: 'Dynamic Fields', labelKey: 'shell.nav.dynamicFields', to: '/settings/dynamic-fields', icon: 'analytics' },
      ],
    },
    // The Duncit CRM Android and iPhone app: its own block at the foot of the
    // sidebar — the newest APK, AAB and IPA, and which Slack channel each build
    // is published to.
    {
      label: 'CRM Mobile App', labelKey: 'shell.nav.crmMobileApp',
      icon: 'installMobile',
      pinBottom: true,
      children: [
        { label: 'Download CRM App', labelKey: 'shell.nav.downloadCrmApp', to: '/download-app', icon: 'installMobile' },
        { label: 'Settings', labelKey: 'shell.nav.settings', to: '/download-app/settings', icon: 'settings' },
      ],
    },
  ],
  modules: [],
} satisfies AppConfig;
