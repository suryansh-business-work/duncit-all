/**
 * Per-app configuration for the Duncit Admin console. Single source of truth
 * that drives the shared `@duncit/shell` chrome (header/sidebar/search), login
 * gating and theme. Reusable configuration only — no dynamic business data.
 * The `key` is the stable portal identifier sent as `portal_key` on login.
 *
 * `requiredRoles` can be overridden at build/runtime via `VITE_REQUIRED_ROLES`
 * (comma separated) so access control stays dynamic without a code change.
 */
import { parseEnvRoles, type AppConfig } from '@duncit/shell';

/**
 * Auto Pods ship behind the `auto_pods` feature flag. The nav child and the
 * search entry are filtered out of the chrome by `AppShell` while the flag is
 * off, and the route redirects — one path, named once, so the three cannot
 * disagree.
 */

export const appConfig = {
  key: 'admin',
  name: 'Admin',
  fullName: 'Duncit Admin',
  tagline: 'Operate the Duncit platform — one place.',
  taglineKey: 'shell.portal.admin.tagline',
  promoTitle: 'One unified portal',
  promoTitleKey: 'shell.portal.admin.promoTitle',
  promoText: 'Every team, every metric — one place. Sign in and get moving.',
  promoTextKey: 'shell.portal.admin.promoText',
  portalLabel: 'Admin Portal',
  loginImage:
    (import.meta.env.VITE_LOGIN_IMAGE as string | undefined) ||
    'https://images.pexels.com/photos/36713016/pexels-photo-36713016.jpeg',
  requiredRoles: parseEnvRoles(import.meta.env.VITE_REQUIRED_ROLES, [
    'SUPER_ADMIN',
    'CITY_ADMIN',
    'ZONAL_ADMIN',
    'SUPPORT_USER',
    'FINANCE_USER',
  ]),
  tokenKey: 'admin_token',
  colorModeKey: 'admin_color_mode',
  nav: [
    { label: 'Dashboard', labelKey: 'shell.nav.dashboard', to: '/dashboard', icon: 'dashboard' },
    {
      label: 'User Management', labelKey: 'shell.nav.userManagement',
      icon: 'people',
      children: [
        { label: 'Users Dashboard', labelKey: 'shell.nav.usersDashboard', to: '/users-dashboard', icon: 'insights' },
        { label: 'Real-Time Dashboard', labelKey: 'shell.nav.realtimeDashboard', to: '/users/realtime', icon: 'speed' },
        { label: 'All Users', labelKey: 'shell.nav.allUsers', to: '/users', icon: 'people' },
        { label: 'Roles', labelKey: 'shell.nav.roles', to: '/rbac/roles', icon: 'shield' },
      ],
    },
    { label: 'Partners', labelKey: 'shell.nav.partners', to: '/partners', icon: 'handshake' },
    // Read-only: the partner apps and their store state. Builds live in Tech › Mobile Applications.
    { label: 'Studio apps', labelKey: 'admin.studioApps.title', to: '/studio-apps', icon: 'installMobile' },
    {
      label: 'Membership', labelKey: 'shell.nav.membership',
      icon: 'ticket',
      children: [
        { label: 'Plans', labelKey: 'shell.nav.plans', to: '/membership/plans', icon: 'description' },
        { label: 'Subscribers', labelKey: 'shell.nav.subscribers', to: '/membership/subscribers', icon: 'people' },
      ],
    },
    {
      label: 'Catalog', labelKey: 'shell.nav.catalog',
      icon: 'inventory',
      children: [
        { label: 'Categories', labelKey: 'shell.nav.categories', to: '/categories', icon: 'accountTree' },
        { label: 'Locations', labelKey: 'shell.nav.locations', to: '/locations', icon: 'location' },
        { label: 'Subscribe for location', labelKey: 'shell.nav.locationSubscriptions', to: '/location-subscriptions', icon: 'notifications' },
      ],
    },
    {
      label: 'Engagement', labelKey: 'shell.nav.engagement',
      icon: 'campaign',
      children: [
        { label: 'Badges', labelKey: 'shell.nav.badges', to: '/badges', icon: 'shield' },
        { label: 'Something for you', labelKey: 'shell.nav.somethingForYou', to: '/something-for-you', icon: 'campaign' },
      ],
    },
    { label: 'Approvals', labelKey: 'shell.nav.approvals', to: '/approvals', icon: 'survey' },
    { label: 'Portal Access', labelKey: 'shell.nav.portalAccess', to: '/portal-access', icon: 'lock' },
    {
      label: 'Email Validations', labelKey: 'shell.nav.emailValidations',
      icon: 'markEmailRead',
      children: [
        { label: 'Dashboard', labelKey: 'shell.nav.dashboard', to: '/email-validations/dashboard', icon: 'insights' },
        { label: 'Logs', labelKey: 'shell.nav.logs', to: '/email-validations/logs', icon: 'receipt' },
      ],
    },
    // Upload Settings moved to the Uploads console (uploads.duncit.com); this
    // entry opens the page that says so and links there.
    { label: 'Upload Settings', labelKey: 'shell.nav.uploadSettings', to: '/upload-settings/portals', icon: 'upload' },
    // One sign-in screen per app: the member app's backdrop and each studio's picture slider.
    {
      label: 'Login Pages', labelKey: 'shell.nav.loginPages',
      icon: 'image',
      children: [
        { label: 'Duncit App', labelKey: 'shell.nav.loginPagesDuncit', to: '/login-pages/duncit', icon: 'installMobile' },
        { label: 'Venue Studio', labelKey: 'shell.nav.loginPagesVenue', to: '/login-pages/venue', icon: 'storefront' },
        { label: 'Host Studio', labelKey: 'shell.nav.loginPagesHost', to: '/login-pages/host', icon: 'celebration' },
        { label: 'Club Admin Studio', labelKey: 'shell.nav.loginPagesClub', to: '/login-pages/club', icon: 'groups' },
        { label: 'Brand Studio', labelKey: 'shell.nav.loginPagesBrand', to: '/login-pages/brand', icon: 'product' },
        { label: 'Gig Jobs', labelKey: 'shell.nav.loginPagesGig', to: '/login-pages/gig', icon: 'work' },
      ],
    },
    {
      label: 'System', labelKey: 'shell.nav.system',
      icon: 'settings',
      children: [
        { label: 'Branding', labelKey: 'shell.nav.branding', to: '/branding', icon: 'tune' },
        { label: 'Settings', labelKey: 'shell.nav.settings', to: '/settings', icon: 'settings' },
        { label: 'Portal App Setting', labelKey: 'shell.nav.portalAppSetting', to: '/portal-app-settings', icon: 'tune' },
      ],
    },
  ],
  searchItems: [
    { label: 'Dashboard', labelKey: 'shell.nav.dashboard', to: '/dashboard', section: 'Dashboard', sectionKey: 'shell.nav.dashboard' },
    {
      label: 'All Users', labelKey: 'shell.nav.allUsers',
      to: '/users',
      section: 'User Management', sectionKey: 'shell.nav.userManagement',
      keywords: ['members', 'customers', 'user', 'roles'],
    },
    {
      label: 'Users Dashboard', labelKey: 'shell.nav.usersDashboard',
      to: '/users-dashboard',
      section: 'User Management', sectionKey: 'shell.nav.userManagement',
      keywords: ['insights', 'analytics', 'last active', 'data issues', 'duplicate', 'missing email', 'missing phone'],
    },
    {
      label: 'Real-Time Dashboard', labelKey: 'shell.nav.realtimeDashboard',
      to: '/users/realtime',
      section: 'User Management', sectionKey: 'shell.nav.userManagement',
      keywords: ['live', 'real time', 'tv', 'active now', 'registrations', 'downloads', 'share link'],
    },
    { label: 'Roles', labelKey: 'shell.nav.roles', to: '/rbac/roles', section: 'User Management', sectionKey: 'shell.nav.userManagement', keywords: ['rbac', 'permissions', 'access'] },
    { label: 'Partners', labelKey: 'shell.nav.partners', to: '/partners', section: 'Partners', sectionKey: 'shell.nav.partners', keywords: ['host', 'venue partner', 'seller', 'club admin'] },
    {
      label: 'Studio apps', labelKey: 'admin.studioApps.title',
      to: '/studio-apps',
      section: 'Partners', sectionKey: 'shell.nav.partners',
      keywords: ['venue studio', 'host studio', 'club admin studio', 'brand studio', 'gig jobs', 'play store', 'app store', 'android', 'ios'],
    },
    {
      label: 'Plans', labelKey: 'shell.nav.plans',
      to: '/membership/plans',
      section: 'Membership', sectionKey: 'shell.nav.membership',
      keywords: ['membership', 'tier', 'pricing', 'access', 'connect', 'elite', 'luxe', 'benefit'],
    },
    {
      label: 'Subscribers', labelKey: 'shell.nav.subscribers',
      to: '/membership/subscribers',
      section: 'Membership', sectionKey: 'shell.nav.membership',
      keywords: ['membership', 'notify', 'waitlist', 'news'],
    },
    { label: 'Categories', labelKey: 'shell.nav.categories', to: '/categories', section: 'Catalog', sectionKey: 'shell.nav.catalog' },
    { label: 'Locations', labelKey: 'shell.nav.locations', to: '/locations', section: 'Catalog', sectionKey: 'shell.nav.catalog' },
    {
      label: 'Subscribe for location', labelKey: 'shell.nav.locationSubscriptions',
      to: '/location-subscriptions',
      section: 'Catalog', sectionKey: 'shell.nav.catalog',
      keywords: ['city', 'launch', 'waitlist', 'notify', 'whatsapp', 'coming soon'],
    },
    { label: 'Badges', labelKey: 'shell.nav.badges', to: '/badges', section: 'Engagement', sectionKey: 'shell.nav.engagement', keywords: ['achievement', 'reward'] },
    { label: 'Something for you', labelKey: 'shell.nav.somethingForYou', to: '/something-for-you', section: 'Engagement', sectionKey: 'shell.nav.engagement', keywords: ['home', 'rail', 'promo', 'cards'] },
    { label: 'Approvals', labelKey: 'shell.nav.approvals', to: '/approvals', section: 'Approvals', sectionKey: 'shell.nav.approvals', keywords: ['approve', 'deny', 'requests'] },
    {
      label: 'Portal Access', labelKey: 'shell.nav.portalAccess',
      to: '/portal-access',
      section: 'Approvals', sectionKey: 'shell.nav.approvals',
      keywords: ['portal', 'access', 'request', 'jump', 'console', 'grant', 'role'],
    },
    {
      label: 'Dashboard', labelKey: 'shell.nav.dashboard',
      to: '/email-validations/dashboard',
      section: 'Email Validations', sectionKey: 'shell.nav.emailValidations',
      keywords: ['email', 'validation', 'verify', 'deliverability', 'analytics', 'valid', 'invalid', 'risky'],
    },
    {
      label: 'Logs', labelKey: 'shell.nav.logs',
      to: '/email-validations/logs',
      section: 'Email Validations', sectionKey: 'shell.nav.emailValidations',
      keywords: ['email', 'validation', 'verify', 'revalidate', 'history', 'log'],
    },
    {
      label: 'Upload Settings', labelKey: 'shell.nav.uploadSettings',
      to: '/upload-settings/portals',
      section: 'System', sectionKey: 'shell.nav.system',
      keywords: ['upload', 'crop', 'compression', 'image', 'video', 'formats', 'moved', 'uploads portal'],
    },
    { label: 'Branding', labelKey: 'shell.nav.branding', to: '/branding', section: 'System', sectionKey: 'shell.nav.system', keywords: ['logo', 'theme', 'identity'] },
    { label: 'Settings', labelKey: 'shell.nav.settings', to: '/settings', section: 'System', sectionKey: 'shell.nav.system', keywords: ['system', 'config', 'preferences'] },
    {
      label: 'Portal App Setting', labelKey: 'shell.nav.portalAppSetting',
      to: '/portal-app-settings',
      section: 'System', sectionKey: 'shell.nav.system',
      keywords: ['portal', 'header', 'chat', 'coworker', 'apps', 'drawer', 'console'],
    },
    {
      label: 'Duncit App', labelKey: 'shell.nav.loginPagesDuncit',
      to: '/login-pages/duncit',
      section: 'Login Pages', sectionKey: 'shell.nav.loginPages',
      keywords: ['login', 'sign in', 'slider', 'background'],
    },
    {
      label: 'Venue Studio', labelKey: 'shell.nav.loginPagesVenue',
      to: '/login-pages/venue',
      section: 'Login Pages', sectionKey: 'shell.nav.loginPages',
      keywords: ['login', 'sign in', 'slider', 'background'],
    },
    {
      label: 'Host Studio', labelKey: 'shell.nav.loginPagesHost',
      to: '/login-pages/host',
      section: 'Login Pages', sectionKey: 'shell.nav.loginPages',
      keywords: ['login', 'sign in', 'slider', 'background'],
    },
    {
      label: 'Club Admin Studio', labelKey: 'shell.nav.loginPagesClub',
      to: '/login-pages/club',
      section: 'Login Pages', sectionKey: 'shell.nav.loginPages',
      keywords: ['login', 'sign in', 'slider', 'background'],
    },
    {
      label: 'Brand Studio', labelKey: 'shell.nav.loginPagesBrand',
      to: '/login-pages/brand',
      section: 'Login Pages', sectionKey: 'shell.nav.loginPages',
      keywords: ['login', 'sign in', 'slider', 'background'],
    },
    {
      label: 'Gig Jobs', labelKey: 'shell.nav.loginPagesGig',
      to: '/login-pages/gig',
      section: 'Login Pages', sectionKey: 'shell.nav.loginPages',
      keywords: ['login', 'sign in', 'slider', 'background'],
    },
  ],
} satisfies AppConfig;
