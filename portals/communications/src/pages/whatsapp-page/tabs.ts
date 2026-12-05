import type { DuncitTabItem } from '@duncit/tabs';
import type { useTranslation } from '@duncit/app-settings';

type Translate = ReturnType<typeof useTranslation>['t'];

/**
 * Communications › WhatsApp is two pages, one per provider: AiSensy (the paid
 * Business API: templates, campaigns, scenarios, their logs and cost) and
 * OpenWA (Duncit's own linked numbers and the groups they run).
 *
 * Activity counts messages from both providers, so it stays with AiSensy, where
 * the cost it reports is billed.
 */
export type AisensyTab =
  | 'dashboard'
  | 'activity'
  | 'campaigns'
  | 'templates'
  | 'automation'
  | 'logs'
  | 'delivery'
  | 'webhooks'
  | 'diagnostics'
  | 'settings';
export type OpenwaTab = 'groups' | 'accounts';

export const WA_PATH = { aisensy: '/whatsapp/aisensy', openwa: '/whatsapp/openwa' } as const;

const OPENWA_TABS: readonly string[] = ['groups', 'accounts'] satisfies OpenwaTab[];

/** The page an old `/whatsapp?selectedtab=<tab>` link belongs on now. Anything else lands on AiSensy. */
export const pathForTab = (tab: string | null): string =>
  tab !== null && OPENWA_TABS.includes(tab) ? WA_PATH.openwa : WA_PATH.aisensy;

/* The order a question is usually asked in: what did this cost, what can I
   send, what do those templates say, what goes out without anybody sending it,
   what actually went out, where each message really is, and what does it cost. */
export const aisensyTabs = (t: Translate): DuncitTabItem<AisensyTab>[] => [
  { value: 'dashboard', label: t('shell.nav.dashboard'), testId: 'whatsapp-tab-dashboard' },
  { value: 'activity', label: t('marketing.waHub.tabActivity'), testId: 'whatsapp-tab-activity' },
  { value: 'campaigns', label: t('shell.nav.campaigns'), testId: 'whatsapp-tab-campaigns' },
  { value: 'templates', label: t('shell.nav.templates'), testId: 'whatsapp-tab-templates' },
  { value: 'automation', label: t('shell.nav.automation'), testId: 'whatsapp-tab-automation' },
  { value: 'logs', label: t('shell.nav.logs'), testId: 'whatsapp-tab-logs' },
  { value: 'delivery', label: t('waDelivery.tabs.delivery'), testId: 'whatsapp-tab-delivery' },
  { value: 'webhooks', label: t('waDelivery.tabs.webhooks'), testId: 'whatsapp-tab-webhooks' },
  { value: 'diagnostics', label: t('waDelivery.tabs.diagnostics'), testId: 'whatsapp-tab-diagnostics' },
  { value: 'settings', label: t('shell.nav.settings'), testId: 'whatsapp-tab-settings' },
];

export const openwaTabs = (t: Translate): DuncitTabItem<OpenwaTab>[] => [
  { value: 'groups', label: t('marketing.waHub.tabGroups'), testId: 'whatsapp-tab-groups' },
  { value: 'accounts', label: t('marketing.waHub.tabAccounts'), testId: 'whatsapp-tab-accounts' },
];
