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
  tagline: 'Duncit work that does itself.',
  taglineKey: 'shell.portal.workflows.tagline',
  promoTitle: 'Every workflow, one console',
  promoTitleKey: 'shell.portal.workflows.promoTitle',
  promoText: 'Build a job once, let it run on time, approve what matters and teach it what to do better.',
  promoTextKey: 'shell.portal.workflows.promoText',
  portalLabel: 'Workflows Portal',
  loginImage:
    import.meta.env.VITE_LOGIN_IMAGE ||
    'https://images.pexels.com/photos/1181311/pexels-photo-1181311.jpeg',
  requiredRoles: parseEnvRoles(import.meta.env.VITE_REQUIRED_ROLES, ['WORKFLOWS_MANAGER']),
  tokenKey: 'workflows_token',
  colorModeKey: 'workflows_color_mode',
  accent: { light: '#5eead4', main: '#0d9488', hover: '#0f766e', active: '#115e59' },
  nav: [
    { label: 'Dashboard', labelKey: 'shell.nav.dashboard', to: '/', icon: 'dashboard' },
    { label: 'Workflows', labelKey: 'shell.nav.workflows', to: '/workflows', icon: 'accountTree' },
    { label: 'Runs', labelKey: 'shell.nav.workflowRuns', to: '/runs', icon: 'timeline' },
    { label: 'Scheduler', labelKey: 'shell.nav.workflowScheduler', to: '/scheduler', icon: 'calendar' },
    { label: 'Approvals', labelKey: 'shell.nav.workflowApprovals', to: '/approvals', icon: 'verified-user' },
    { label: 'Agentic Decision Logs', labelKey: 'shell.nav.workflowDecisions', to: '/decisions', icon: 'ai' },
    { label: 'Workflows Setting', labelKey: 'shell.nav.workflowSettings', to: '/settings', icon: 'settings' },
  ],
  modules: [],
} satisfies AppConfig;
