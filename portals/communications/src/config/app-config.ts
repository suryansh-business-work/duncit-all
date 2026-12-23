import { parseEnvRoles, type AppConfig } from '@duncit/shell';

/**
 * Per-app configuration. Single source of truth for the shared shell
 * (layout, login gating, theme accent, nav). `requiredRoles` is overridable
 * via `VITE_REQUIRED_ROLES` so access control stays dynamic.
 */
export const appConfig = {
  key: 'communications',
  name: 'Communications',
  fullName: 'Duncit Communications',
  tagline: 'Every message Duncit sends, in one place.',
  taglineKey: 'shell.portal.communications.tagline',
  promoTitle: 'Every message, one console',
  promoTitleKey: 'shell.portal.communications.promoTitle',
  promoText: 'Email, SMS, WhatsApp and push — what Duncit tells its members, and how it lands.',
  promoTextKey: 'shell.portal.communications.promoText',
  portalLabel: 'Communications Portal',
  loginImage:
    import.meta.env.VITE_LOGIN_IMAGE ||
    'https://images.pexels.com/photos/1591062/pexels-photo-1591062.jpeg',
  requiredRoles: parseEnvRoles(import.meta.env.VITE_REQUIRED_ROLES, ['COMMUNICATIONS_MANAGER']),
  tokenKey: 'communications_token',
  colorModeKey: 'communications_color_mode',
  accent: { light: '#67e8f9', main: '#0891b2', hover: '#0e7490', active: '#155e75' },
  nav: [
    { label: 'Dashboard', labelKey: 'shell.nav.dashboard', to: '/', icon: 'dashboard' },
    {
      label: 'Emails', labelKey: 'shell.nav.emails',
      icon: 'email',
      children: [
        // First: the board is where you look before you know which template or
        // which row you are after.
        { label: 'Dashboard', labelKey: 'shell.nav.dashboard', to: '/emails/dashboard', icon: 'dashboard' },
        { label: 'Templates', labelKey: 'shell.nav.templates', to: '/emails/templates', icon: 'description' },
        { label: 'Fragments', labelKey: 'shell.nav.fragments', to: '/emails/fragments', icon: 'widgets' },
        { label: 'Logs', labelKey: 'shell.nav.logs', to: '/emails/logs', icon: 'article' },
        // Who switched which email off or back on, from where, when and why.
        { label: 'Mail Preferences', labelKey: 'shell.nav.mailPreferences', to: '/emails/mail-preferences', icon: 'rule' },
        // Company mailboxes send each other AI-written mail so Gmail learns they are wanted senders.
        { label: 'Warm-up', labelKey: 'shell.nav.emailWarmup', to: '/emails/warm-up', icon: 'speed' },
        // Connecting the mailbox only — the reply and the queue are Support's,
        // so the rest of this feature is in the Support portal.
        { label: 'Mail Automation', labelKey: 'shell.nav.mailAutomation', to: '/mail-automation', icon: 'markEmailRead' },
      ],
    },
    {
      // One section, one page per provider: OpenWA is Duncit's own linked
      // numbers and the groups they run; AiSensy is the paid Business API
      // (templates, campaigns, scenarios, their logs and cost).
      label: 'WhatsApp', labelKey: 'shell.nav.whatsapp',
      icon: 'whatsapp',
      children: [
        { label: 'OpenWA', labelKey: 'shell.nav.openwa', to: '/whatsapp/openwa', icon: 'chat' },
        { label: 'AiSensy', labelKey: 'shell.nav.aisensy', to: '/whatsapp/aisensy', icon: 'whatsapp' },
      ],
    },
    {
      // A group header, not a link: the workspace (channels, messages, the bot)
      // and what Support and Finance posted there.
      label: 'Slack', labelKey: 'shell.nav.slack',
      icon: 'chat',
      children: [
        { label: 'Workspace', labelKey: 'shell.nav.slackWorkspace', to: '/slack', icon: 'chat' },
        { label: 'Slack logs', labelKey: 'shell.nav.slackLogs', to: '/slack/logs', icon: 'article' },
      ],
    },
    {
      // MSG91's own records of the OTP widget that carries every phone code —
      // read live from MSG91, never copied here. Settings is the keys behind
      // them: the MSG91 category of Tech's Environment Variables on a page of its
      // own. The whole menu lives here; Tech no longer has one.
      label: 'MSG91 OTP Logs', labelKey: 'shell.nav.msg91OtpLogs',
      icon: 'phone',
      children: [
        { label: 'Logs', labelKey: 'shell.nav.logs', to: '/msg91-otp/logs', icon: 'article' },
        { label: 'Analytics', labelKey: 'shell.nav.analytics', to: '/msg91-otp/analytics', icon: 'analytics' },
        { label: 'MSG91 Settings', labelKey: 'shell.nav.msg91Settings', to: '/msg91-otp/settings', icon: 'tune' },
      ],
    },
    {
      // Every CRM call through Twilio or Vobiz: what it cost, the Vobiz credit,
      // the AI agent's latency and each call's event timeline. Carrier keys sit
      // on Carrier Settings, the VOBIZ / TWILIO categories of Environment Variables.
      label: 'Calls', labelKey: 'shell.nav.calls',
      icon: 'callback',
      children: [
        { label: 'Dashboard', labelKey: 'shell.nav.dashboard', to: '/calls', icon: 'dashboard' },
        { label: 'All Calls', labelKey: 'shell.nav.callLogs', to: '/calls/logs', icon: 'article' },
        { label: 'Vobiz Account', labelKey: 'shell.nav.vobizAccount', to: '/calls/vobiz', icon: 'wallet' },
        { label: 'Event Log', labelKey: 'shell.nav.callEvents', to: '/calls/events', icon: 'timeline' },
        { label: 'Carrier Settings', labelKey: 'shell.nav.callSettings', to: '/calls/settings', icon: 'tune' },
      ],
    },
  ],
  modules: [],
} satisfies AppConfig;
