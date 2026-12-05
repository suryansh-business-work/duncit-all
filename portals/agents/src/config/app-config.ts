import { parseEnvRoles, type AppConfig } from '@duncit/shell';

/**
 * Per-app configuration. Single source of truth for the shared shell
 * (layout, login gating, theme accent, nav). `requiredRoles` is overridable
 * via `VITE_REQUIRED_ROLES` so access control stays dynamic; SUPER_ADMIN
 * always passes. The server's PORTAL_ROLE_REQUIREMENTS.agents decides.
 */
export const appConfig = {
  key: 'agents',
  name: 'Agents',
  fullName: 'Duncit Agents',
  tagline: 'Duncit bots and automations, in one place.',
  taglineKey: 'shell.portal.agents.tagline',
  promoTitle: 'Every bot, one console',
  promoTitleKey: 'shell.portal.agents.promoTitle',
  promoText: 'The home of Duncit’s bots: club WhatsApp rules, their runs and their health.',
  promoTextKey: 'shell.portal.agents.promoText',
  portalLabel: 'Agents Portal',
  loginImage:
    import.meta.env.VITE_LOGIN_IMAGE ||
    'https://images.pexels.com/photos/1181311/pexels-photo-1181311.jpeg',
  requiredRoles: parseEnvRoles(import.meta.env.VITE_REQUIRED_ROLES, ['AGENTS_MANAGER']),
  tokenKey: 'agents_token',
  colorModeKey: 'agents_color_mode',
  accent: { light: '#a5b4fc', main: '#4f46e5', hover: '#4338ca', active: '#3730a3' },
  nav: [
    { label: 'Dashboard', labelKey: 'shell.nav.dashboard', to: '/', icon: 'dashboard' },
    { label: 'WhatsApp Logs', labelKey: 'shell.nav.whatsappLogs', to: '/messages', icon: 'whatsapp' },
    {
      label: 'WhatsApp Bots',
      labelKey: 'shell.nav.whatsappBots',
      icon: 'ai',
      children: [
        { label: 'AiSensy', labelKey: 'shell.nav.aisensy', to: '/whatsapp/aisensy', icon: 'whatsapp' },
        { label: 'OpenWA', labelKey: 'shell.nav.openwa', to: '/whatsapp/openwa', icon: 'chat' },
      ],
    },
  ],
  modules: [],
} satisfies AppConfig;
