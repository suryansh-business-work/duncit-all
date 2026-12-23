import { parseEnvRoles, type AppConfig } from '@duncit/shell';

/**
 * Per-app configuration. Single source of truth for the shared shell
 * (layout, login gating, theme accent, nav). `requiredRoles` is overridable
 * via `VITE_REQUIRED_ROLES` so access control stays dynamic.
 */
export const appConfig = {
  key: 'website-app',
  name: 'Website',
  fullName: 'Duncit Website',
  tagline: 'Manage website content, pages and publishing.',
  taglineKey: 'shell.portal.websiteApp.tagline',
  promoTitle: "Your site, managed",
  promoTitleKey: 'shell.portal.websiteApp.promoTitle',
  promoText: "Publish content, careers and updates from one place.",
  promoTextKey: 'shell.portal.websiteApp.promoText',
  portalLabel: 'Website Portal',
  loginImage:
    import.meta.env.VITE_LOGIN_IMAGE ||
    'https://images.pexels.com/photos/8524940/pexels-photo-8524940.jpeg',
  requiredRoles: parseEnvRoles(import.meta.env.VITE_REQUIRED_ROLES, ['WEBSITE_MANAGER']),
  tokenKey: 'website_app_token',
  colorModeKey: 'website_app_color_mode',
  accent: { light: '#93c5fd', main: '#2563eb', hover: '#1d4ed8', active: '#1e40af' },
  // Blog, Careers, Newsroom and the Reel Slider of a CMS site are managed inside
  // that website (Websites → a site's tabs); the inboxes and duncit.com's job
  // posts stay here.
  nav: [
    { label: 'Dashboard', labelKey: 'shell.nav.dashboard', to: '/', icon: 'dashboard' },
    { label: 'Websites', labelKey: 'shell.nav.websites', to: '/sites', icon: 'language' },
    { label: 'Newsletter Submission', labelKey: 'shell.nav.newsletterSubmission', to: '/newsletter', icon: 'email' },
    { label: 'Contact Submission', labelKey: 'shell.nav.contactSubmission', to: '/contact-submissions', icon: 'contactMail' },
    { label: 'Careers', labelKey: 'shell.nav.careers', to: '/careers', icon: 'work' },
    { label: 'Job Applications', labelKey: 'shell.nav.jobApplications', to: '/job-applications', icon: 'personSearch' },
    { label: 'Navigation', labelKey: 'shell.nav.navigation', to: '/navigation', icon: 'accountTree' },
    { label: 'Solutions', labelKey: 'shell.nav.solutions', to: '/solutions', icon: 'widgets' },
    { label: 'Earn with Duncit', labelKey: 'shell.nav.earnWithDuncit', to: '/earn', icon: 'volunteer-activism' },
    { label: 'Apps', labelKey: 'shell.nav.apps', to: '/apps', icon: 'apps' },
    { label: 'Banners', labelKey: 'shell.nav.banners', to: '/banners', icon: 'campaign' },
  ],
  modules: [],
} satisfies AppConfig;
