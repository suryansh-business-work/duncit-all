import { parseEnvRoles, type AppConfig } from '@duncit/shell';

/**
 * Per-app configuration. Single source of truth for the shared shell
 * (layout, login gating, theme accent, nav). `requiredRoles` is overridable
 * via `VITE_REQUIRED_ROLES` so access control stays dynamic; SUPER_ADMIN
 * always passes. The server's PORTAL_ROLE_REQUIREMENTS.learning decides.
 */
export const appConfig = {
  key: 'learning',
  name: 'Learning',
  fullName: 'Duncit Learning',
  tagline: 'Duncit learning, in one place.',
  taglineKey: 'shell.portal.learning.tagline',
  promoTitle: 'All learning, one console',
  promoTitleKey: 'shell.portal.learning.promoTitle',
  promoText: 'The home of Duncit learning. Its first screens are on the way.',
  promoTextKey: 'shell.portal.learning.promoText',
  portalLabel: 'Learning Portal',
  loginImage:
    import.meta.env.VITE_LOGIN_IMAGE ||
    'https://images.pexels.com/photos/5905709/pexels-photo-5905709.jpeg',
  requiredRoles: parseEnvRoles(import.meta.env.VITE_REQUIRED_ROLES, ['LEARNING_MANAGER']),
  tokenKey: 'learning_token',
  colorModeKey: 'learning_color_mode',
  accent: { light: '#a5b4fc', main: '#4f46e5', hover: '#4338ca', active: '#3730a3' },
  nav: [{ label: 'Dashboard', labelKey: 'shell.nav.dashboard', to: '/', icon: 'dashboard' }],
  modules: [],
} satisfies AppConfig;
