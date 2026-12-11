import { useState } from 'react';
import { Alert, Box, LinearProgress } from '@mui/material';
import { DuncitTabs, tabPanelProps, useTabParam, type DuncitTabItem } from '@duncit/tabs';
import { PageHeader } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import type { SocialIdea } from './publish.queries';
import { useSocialSetup } from './useSocialSetup';
import AccountsTab from './accounts/AccountsTab';
import PublishTab from './publish/PublishTab';
import ComposerDialog, { type ComposerRequest } from './publish/ComposerDialog';
import PostsTab from './posts/PostsTab';
import PostDetailDrawer from './posts/PostDetailDrawer';
import AnalyticsTab from './analytics/AnalyticsTab';
import MonitoringTab from './monitoring/MonitoringTab';
import MentionsTab from './mentions/MentionsTab';
import HashtagsTab from './hashtags/HashtagsTab';
import ManualTasksTab from './manual-tasks/ManualTasksTab';
import PublishGuardTab from './publish-guard/PublishGuardTab';
import IdeasTab from './ideas/IdeasTab';
import SocialSettingsTab from './settings/SocialSettingsTab';
import ProfileLinksTab from './profile-links/ProfileLinksTab';
import AutoRepliesTab from './auto-replies/AutoRepliesTab';
import WebhooksTab from './webhooks/WebhooksTab';
import IntelligenceTab from './intelligence/IntelligenceTab';
import ConnectPicker from './accounts/ConnectPicker';
import { ideaText } from './ideas/idea-text';

type Tab = 'accounts' | 'publish' | 'posts' | 'analytics' | 'monitoring' | 'mentions' | 'hashtags' | 'tasks' | 'guard' | 'intelligence' | 'ideas' | 'auto-replies' | 'webhooks' | 'profile-links' | 'settings';
type Translate = ReturnType<typeof useTranslation>['t'];

/** Connect, then plan and post, then read how it went, then listen — ideas for what next, the rules that answer, whether Meta's events arrive, and the module's settings. */
const socialTabs = (t: Translate): DuncitTabItem<Tab>[] => [
  { value: 'accounts', label: t('marketing.social.tabAccounts') },
  { value: 'publish', label: t('marketing.social.tabPublish') },
  { value: 'posts', label: t('marketing.social.tabPosts') },
  { value: 'analytics', label: t('marketing.social.tabAnalytics') },
  { value: 'monitoring', label: t('marketing.social.tabMonitoring') },
  { value: 'mentions', label: t('marketing.social.tabMentions') },
  { value: 'hashtags', label: t('marketing.social.tabHashtags') },
  { value: 'tasks', label: t('marketing.social.tabTasks') },
  { value: 'guard', label: t('marketing.social.tabGuard') },
  { value: 'intelligence', label: t('marketing.social.tabIntelligence') },
  { value: 'ideas', label: t('marketing.social.tabIdeas') },
  { value: 'auto-replies', label: t('marketing.social.tabAutoReplies') },
  { value: 'webhooks', label: t('marketing.social.tabWebhooks') },
  { value: 'profile-links', label: t('marketing.social.tabProfileLinks') },
  { value: 'settings', label: t('marketing.social.tabSettings') },
];

/**
 * Marketing → Social Accounts: Duncit's Buffer. Connect the pages and
 * channels, write and schedule posts to them, see every post and how it did,
 * watch the comments, and get AI ideas and analysis.
 *
 * The network apps' keys are never asked for here — they live under Settings ›
 * Integrations, one entry per network, and a network without one says so and
 * links there. The composer and the post detail live at page level, so any tab
 * can open them.
 */
export default function SocialAccountsPage() {
  const { t } = useTranslation();
  const tabs = useTabParam<Tab>({ items: socialTabs(t), fallback: 'accounts' });
  const { providers, accounts, loading, error, reload } = useSocialSetup();
  const [composer, setComposer] = useState<ComposerRequest | null>(null);
  const [openPostId, setOpenPostId] = useState<string | null>(null);

  const pickIdea = (idea: SocialIdea) => setComposer({ text: ideaText(idea), idea_id: idea.id });

  return (
    <Box sx={{ p: 2 }} data-testid="social-accounts-page">
      <PageHeader title={t('marketing.social.title')} subtitle={t('marketing.social.subtitle')} sx={{ mb: 2 }} />
      <DuncitTabs {...tabs} idPrefix="social" variant="scrollable" scrollButtons="auto" sx={{ mb: 2 }} />
      {loading && <LinearProgress sx={{ mb: 2 }} />}
      {error && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {parseApiError(error)}
        </Alert>
      )}
      <Box {...tabPanelProps('social', tabs.value)}>
        {tabs.value === 'accounts' && <AccountsTab providers={providers} accounts={accounts} onChanged={reload} returnTo="ACCOUNTS" />}
        {tabs.value === 'publish' && <PublishTab onCompose={setComposer} onOpenPost={setOpenPostId} />}
        {tabs.value === 'posts' && <PostsTab accounts={accounts} onOpenPost={setOpenPostId} />}
        {tabs.value === 'analytics' && <AnalyticsTab accounts={accounts} />}
        {tabs.value === 'monitoring' && <MonitoringTab accounts={accounts} onChanged={reload} />}
        {tabs.value === 'mentions' && <MentionsTab />}
        {tabs.value === 'hashtags' && <HashtagsTab accounts={accounts} />}
        {tabs.value === 'tasks' && <ManualTasksTab accounts={accounts} />}
        {tabs.value === 'guard' && <PublishGuardTab />}
        {tabs.value === 'intelligence' && <IntelligenceTab />}
        {tabs.value === 'ideas' && <IdeasTab onUse={pickIdea} />}
        {tabs.value === 'auto-replies' && <AutoRepliesTab accounts={accounts} />}
        {tabs.value === 'webhooks' && <WebhooksTab />}
        {tabs.value === 'profile-links' && <ProfileLinksTab />}
        {tabs.value === 'settings' && <SocialSettingsTab />}
      </Box>

      <ConnectPicker onDone={reload} />
      <ComposerDialog request={composer} accounts={accounts} onClose={() => setComposer(null)} />
      <PostDetailDrawer postId={openPostId} onClose={() => setOpenPostId(null)} />
    </Box>
  );
}
