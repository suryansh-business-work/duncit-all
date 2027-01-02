import { parseEnvRoles, type AppConfig } from '@duncit/shell';

/**
 * Per-app configuration. Single source of truth for the shared shell
 * (layout, login gating, theme accent, nav). `requiredRoles` is overridable
 * via `VITE_REQUIRED_ROLES` so access control stays dynamic.
 */
export const appConfig = {
  key: 'support',
  name: 'Support',
  fullName: 'Duncit Support',
  tagline: 'Handle customer tickets and support conversations.',
  taglineKey: 'shell.portal.support.tagline',
  promoTitle: 'One unified desk',
  promoTitleKey: 'shell.portal.support.promoTitle',
  promoText: 'Every ticket, every conversation — one place. Sign in and get moving.',
  promoTextKey: 'shell.portal.support.promoText',
  portalLabel: 'Support Portal',
  loginImage:
    import.meta.env.VITE_LOGIN_IMAGE ||
    'https://images.pexels.com/photos/5453823/pexels-photo-5453823.jpeg',
  // SUPPORT_USER (Support Agent) works the desk; manager-only actions (FAQs,
  // Mail Automation rules) stay manager-only on the server.
  requiredRoles: parseEnvRoles(import.meta.env.VITE_REQUIRED_ROLES, ['SUPPORT_MANAGER', 'SUPPORT_USER']),
  tokenKey: 'support_token',
  colorModeKey: 'support_color_mode',
  accent: { light: '#6ee7b7', main: '#10b981', hover: '#059669', active: '#047857' },
  nav: [
    { label: 'Dashboard', labelKey: 'shell.nav.dashboard', to: '/', icon: 'dashboard' },
    { label: 'SOS Alerts', labelKey: 'shell.nav.sosAlerts', to: '/sos', icon: 'sos' },
    { label: 'Callback Requests', labelKey: 'shell.nav.callbackRequests', to: '/callbacks', icon: 'callback' },
    { label: 'Tickets', labelKey: 'shell.nav.tickets', to: '/tickets', icon: 'ticket' },
    { label: 'Chat with Us', labelKey: 'shell.nav.chatWithUs', to: '/live-chat', icon: 'chat' },
    {
      // A group header, not a link: problems buyers report with pod-shop items.
      // The pet store's own tickets are answered in the Ecomm portal.
      label: 'E-commerce', labelKey: 'shell.nav.supportCommerce',
      icon: 'marketplace',
      children: [
        { label: 'Overview', labelKey: 'shell.nav.overview', to: '/ecommerce', icon: 'dashboard' },
        { label: 'Item issues', labelKey: 'shell.nav.itemIssues', to: '/ecommerce/issues', icon: 'inventory' },
      ],
    },
    {
      // A group header, not a link. One FAQ collection is authored here for
      // three audiences — the app's members, the partner surfaces, and the
      // questions duncit.com visitors asked that nothing answers yet. The
      // submissions queue moved out of the Website portal, whose managers
      // could triage a question but could not write the answer it asks for.
      label: 'FAQs', labelKey: 'shell.nav.faqs',
      icon: 'help',
      children: [
        { label: 'App FAQs', labelKey: 'shell.nav.appFaqs', to: '/faqs', icon: 'menuBook' },
        { label: 'Partner FAQs', labelKey: 'shell.nav.partnerFaqs', to: '/partners/faqs', icon: 'handshake' },
        { label: 'FAQ Submissions', labelKey: 'shell.nav.faqSubmissions', to: '/faqs/submissions', icon: 'contactMail' },
      ],
    },
    {
      // A group header, not a link: the videos members watch from the app's
      // Learnings menu (code name: tutorials), and the topics they filter them by.
      label: 'Learnings', labelKey: 'shell.nav.tutorials',
      icon: 'movie',
      children: [
        { label: 'Videos', labelKey: 'shell.nav.tutorialVideos', to: '/learnings', icon: 'movie' },
        { label: 'Topics', labelKey: 'shell.nav.tutorialTopics', to: '/learnings/topics', icon: 'flag' },
        { label: 'Insights', labelKey: 'shell.nav.tutorialInsights', to: '/learnings/insights', icon: 'insights' },
        { label: 'Settings', labelKey: 'shell.nav.tutorialSettings', to: '/learnings/settings', icon: 'settings' },
      ],
    },
    { label: 'Mail Automation', labelKey: 'shell.nav.mailAutomation', to: '/mail-automation', icon: 'markEmailRead' },
    {
      // A group header, not a link: the two children are the list and the
      // config that decides what the app's form even offers.
      label: 'Reported Problems', labelKey: 'shell.nav.reportedProblems',
      icon: 'ticket',
      children: [
        { label: 'Problems', labelKey: 'shell.nav.problems', to: '/reported-problems', icon: 'ticket' },
        { label: 'Settings', labelKey: 'shell.nav.settings', to: '/reported-problems/settings', icon: 'settings' },
      ],
    },
    // Which Slack channel each queue above is posted to, with a link back here.
    { label: 'Slack alerts', labelKey: 'shell.nav.slackAlerts', to: '/slack-alerts', icon: 'notifications' },
  ],
  modules: [],
} satisfies AppConfig;
