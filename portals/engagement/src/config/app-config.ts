import { parseEnvRoles, type AppConfig } from '@duncit/shell';

/**
 * Per-app configuration. Single source of truth for the shared shell
 * (layout, login gating, theme accent, nav). `requiredRoles` is overridable
 * via `VITE_REQUIRED_ROLES` so access control stays dynamic; SUPER_ADMIN
 * always passes. The server's PORTAL_ROLE_REQUIREMENTS.engagement decides.
 */
export const appConfig = {
  key: 'engagement',
  name: 'Engagement',
  fullName: 'Duncit Engagement',
  tagline: 'Every onboarded partner, and how engaged they are.',
  taglineKey: 'shell.portal.engagement.tagline',
  promoTitle: 'All engagement, one console',
  promoTitleKey: 'shell.portal.engagement.promoTitle',
  promoText:
    'Hosts, venues, club admins and Partner Brands with their pods, sales, clickstream and issues. Call the quiet ones and send lists to Marketing.',
  promoTextKey: 'shell.portal.engagement.promoText',
  portalLabel: 'Engagement Portal',
  loginImage:
    import.meta.env.VITE_LOGIN_IMAGE ||
    'https://images.pexels.com/photos/3184418/pexels-photo-3184418.jpeg',
  requiredRoles: parseEnvRoles(import.meta.env.VITE_REQUIRED_ROLES, ['ENGAGEMENT_MANAGER']),
  tokenKey: 'engagement_token',
  colorModeKey: 'engagement_color_mode',
  accent: { light: '#f9a8d4', main: '#db2777', hover: '#be185d', active: '#9d174d' },
  nav: [
    { label: 'Dashboard', labelKey: 'shell.nav.dashboard', to: '/', icon: 'dashboard' },
    { label: 'Partners', labelKey: 'shell.nav.partners', to: '/partners', icon: 'handshake' },
    { label: 'Settings', labelKey: 'shell.nav.settings', to: '/settings', icon: 'settings' },
  ],
  modules: [],
} satisfies AppConfig;
