import { parseEnvRoles, type AppConfig } from '@duncit/shell';

/**
 * Per-app configuration. Single source of truth for the shared shell
 * (layout, login gating, theme accent, nav). `requiredRoles` is overridable
 * via `VITE_REQUIRED_ROLES` so access control stays dynamic; SUPER_ADMIN
 * always passes. The server's PORTAL_ROLE_REQUIREMENTS.workflows decides.
 */
export const appConfig = {
  key: 'workflows',
  name: 'Workflows',
  fullName: 'Duncit Workflows',
  tagline: 'Duncit workflows, in one place.',
  taglineKey: 'shell.portal.workflows.tagline',
  promoTitle: 'Every workflow, one console',
  promoTitleKey: 'shell.portal.workflows.promoTitle',
  promoText: 'The home of Duncit’s workflows. Its first screens are on the way.',
  promoTextKey: 'shell.portal.workflows.promoText',
  portalLabel: 'Workflows Portal',
  loginImage:
    import.meta.env.VITE_LOGIN_IMAGE ||
    'https://images.pexels.com/photos/1181311/pexels-photo-1181311.jpeg',
  requiredRoles: parseEnvRoles(import.meta.env.VITE_REQUIRED_ROLES, ['WORKFLOWS_MANAGER']),
  tokenKey: 'workflows_token',
  colorModeKey: 'workflows_color_mode',
  accent: { light: '#5eead4', main: '#0d9488', hover: '#0f766e', active: '#115e59' },
  nav: [{ label: 'Dashboard', labelKey: 'shell.nav.dashboard', to: '/', icon: 'dashboard' }],
  modules: [],
} satisfies AppConfig;
