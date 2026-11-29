import { parseEnvRoles, SUPER_ROLE, type AppConfig } from '@duncit/shell';

/**
 * Per-app configuration. Single source of truth for the shared shell
 * (layout, login gating, theme accent, nav). `requiredRoles` is overridable
 * via `VITE_REQUIRED_ROLES` so access control stays dynamic; SUPER_ADMIN
 * always passes. The server's PORTAL_ROLE_REQUIREMENTS.uploads decides.
 */
export const appConfig = {
  key: 'uploads',
  name: 'Uploads',
  fullName: 'Duncit Uploads',
  tagline: 'Every file uploaded on Duncit, where it lives and who put it there.',
  taglineKey: 'shell.portal.uploads.tagline',
  promoTitle: 'Every upload, one place',
  promoTitleKey: 'shell.portal.uploads.promoTitle',
  promoText: 'Browse every image, video and document across ImageKit and the VPS store, with its AI audit and full history.',
  promoTextKey: 'shell.portal.uploads.promoText',
  portalLabel: 'Uploads Portal',
  loginImage:
    import.meta.env.VITE_LOGIN_IMAGE ||
    'https://images.pexels.com/photos/1181675/pexels-photo-1181675.jpeg',
  requiredRoles: parseEnvRoles(import.meta.env.VITE_REQUIRED_ROLES, ['UPLOADS_MANAGER', 'TECH_MANAGER']),
  tokenKey: 'uploads_token',
  colorModeKey: 'uploads_color_mode',
  accent: { light: '#7dd3fc', main: '#0284c7', hover: '#0369a1', active: '#075985' },
  nav: [
    { label: 'Dashboard', labelKey: 'shell.nav.dashboard', to: '/', icon: 'dashboard' },
    { label: 'Files', labelKey: 'shell.nav.files', to: '/files', icon: 'storage' },
    { label: 'Upload', labelKey: 'shell.nav.uploadFiles', to: '/upload', icon: 'upload' },
    { label: 'Media Organizer', labelKey: 'shell.nav.mediaOrganizer', to: '/organizer', icon: 'image' },
    {
      label: 'Upload Settings',
      labelKey: 'shell.nav.uploadSettings',
      icon: 'tune',
      children: [
        { label: 'Portals Upload Setting', labelKey: 'shell.nav.portalsUploadSetting', to: '/settings/portals', icon: 'tune' },
        { label: 'Mobile App', labelKey: 'shell.nav.mobileApp', to: '/settings/mobile', icon: 'tune' },
        { label: 'mWeb Upload Setting', labelKey: 'shell.nav.mwebUploadSetting', to: '/settings/mweb', icon: 'tune' },
      ],
    },
  ],
  modules: [],
} satisfies AppConfig;

/**
 * Who may change files and settings here: delete, rescan, import, backfill and
 * save upload settings. Mirrors the server's UPLOADS write roles, which is what
 * actually decides — this only shapes the UI. TECH_MANAGER reads only.
 */
export const writerRoles: readonly string[] = [SUPER_ROLE, 'UPLOADS_MANAGER'];
