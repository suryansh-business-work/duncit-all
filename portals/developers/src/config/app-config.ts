/**
 * Per-app configuration. Single source of truth for the shared shell
 * (layout, login gating, theme accent, nav). `requiredRoles` is overridable
 * via `VITE_REQUIRED_ROLES` so access control stays dynamic.
 */
import { parseEnvRoles, type AppConfig } from '@duncit/shell';

export const appConfig = {
  key: 'developers',
  name: 'Developers',
  fullName: 'Duncit Developers',
  tagline: 'API keys and venue APIs — availability, slots and bookings.',
  taglineKey: 'shell.portal.developers.tagline',
  promoTitle: 'Build on Duncit',
  promoTitleKey: 'shell.portal.developers.promoTitle',
  promoText:
    'Generate API keys and integrate venue discovery, slot availability and slot booking into your own products.',
  promoTextKey: 'shell.portal.developers.promoText',
  portalLabel: 'Developers Portal',
  loginImage:
    import.meta.env.VITE_LOGIN_IMAGE ||
    'https://images.pexels.com/photos/574071/pexels-photo-574071.jpeg',
  requiredRoles: parseEnvRoles(import.meta.env.VITE_REQUIRED_ROLES, ['DEVELOPERS_MANAGER']),
  tokenKey: 'developers_token',
  colorModeKey: 'developers_color_mode',
  accent: { light: '#a5b4fc', main: '#6366f1', hover: '#4f46e5', active: '#4338ca' },
  nav: [
    { label: 'Dashboard', labelKey: 'shell.nav.dashboard', to: '/', icon: 'dashboard' },
    { label: 'API Keys', labelKey: 'shell.nav.apiKeys', to: '/keys', icon: 'key' },
    { label: 'API Reference', labelKey: 'shell.nav.apiReference', to: '/docs', icon: 'docs' },
    { label: 'Onboarding API', labelKey: 'shell.nav.onboardingApi', to: '/onboarding-api', icon: 'code' },
    { label: 'Integration Logs', labelKey: 'shell.nav.integrationLogs', to: '/onboarding-api/logs', icon: 'hub' },
  ],
  modules: [],
} satisfies AppConfig;
