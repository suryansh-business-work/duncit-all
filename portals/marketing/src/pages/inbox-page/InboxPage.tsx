import { useCallback, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { useQuery } from '@apollo/client/react';
import { Alert, Box, Chip, Stack } from '@mui/material';
import SettingsIcon from '@mui/icons-material/SettingsOutlined';
import { DuncitButton } from '@duncit/buttons';
import { DuncitTabs, tabPanelProps, useTabParam, type DuncitTabItem } from '@duncit/tabs';
import { PageHeader, type PortalTourStep } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import { useUserData } from '@duncit/user-context';
import type { Translate } from '@duncit/shell';
import RunsGuide from '../activity-page/RunsGuide';
import CommentSettingsDialog from './CommentSettingsDialog';
import { INBOX_CHANNELS, INBOX_CHANNEL_LABEL, inboxViewOf } from './copy';
import type { InboxChannel } from './dm.queries';
import InboxChannelPanel from './InboxChannelPanel';
import InboxSummaryCards from './InboxSummaryCards';
import InboxDrawer from './drawer/InboxDrawer';
import { SOCIAL_INBOX_SETUP, type CommentAccount, type InboxComment, type InboxSetup, type SocialReplyCapability } from './queries';
import { canDeleteComments } from './roles';

const TOUR_ID = 'marketing.inbox';
const NO_ACCOUNTS: CommentAccount[] = [];
const NO_CAPABILITIES: SocialReplyCapability[] = [];

const tourSteps = (t: Translate): PortalTourStep[] => [
  { anchor: 'inbox-cards', title: t('marketing.inbox.tourCardsTitle'), body: t('marketing.inbox.tourCardsBody') },
  { anchor: 'inbox-table', title: t('marketing.inbox.tourTableTitle'), body: t('marketing.inbox.tourTableBody') },
];

const channelTabs = (t: Translate): DuncitTabItem<InboxChannel>[] => INBOX_CHANNELS.map((value) => ({ value, label: t(INBOX_CHANNEL_LABEL[value]) }));

/**
 * Direct messages → Comments: every comment and Threads reply from every
 * connected account, worked as one queue; the All tab lists the DMs beside
 * them and opens each in its network's chat. `?channel=` picks the tab (all,
 * comments, threads); `?view=FLAGGED` (OPEN, UNASSIGNED, MINE) pins the slice
 * a card opens — everything otherwise. The Flagged view is the AI review the
 * Monitoring tab shows, so the two read the same verdicts. Settings says what
 * the automation does with a comment once the AI has read it.
 */
export default function InboxPage() {
  const { t } = useTranslation();
  const { user } = useUserData();
  const [params, setParams] = useSearchParams();
  const view = inboxViewOf(params);
  const tabs = useTabParam<InboxChannel>({ items: channelTabs(t), fallback: 'all', param: 'channel' });
  const [openComment, setOpenComment] = useState<InboxComment | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const tableRefetch = useRef<(() => void) | null>(null);
  const cardsRefetch = useRef<(() => void) | null>(null);
  const { data, error } = useQuery<InboxSetup>(SOCIAL_INBOX_SETUP);
  const accounts = data?.socialAccounts ?? NO_ACCOUNTS;
  const automated = data?.socialCommentSettings.enabled;

  const refresh = useCallback(() => {
    tableRefetch.current?.();
    cardsRefetch.current?.();
  }, []);
  const commentChanged = useCallback(
    (comment: InboxComment) => {
      setOpenComment(comment);
      refresh();
    },
    [refresh]
  );
  const showAll = view !== 'ALL';
  const toggle = (
    <DuncitButton
      variant="text"
      onClick={() => setParams({ channel: tabs.value, view: showAll ? 'ALL' : 'OPEN' })}
      data-testid="inbox-toggle-all"
    >
      {showAll ? t('marketing.inbox.showEverything') : t('marketing.inbox.showOpen')}
    </DuncitButton>
  );

  const actions = (
    <>
      {automated !== undefined && (
        <Chip
          size="small"
          variant="outlined"
          color={automated ? 'success' : 'default'}
          label={automated ? t('marketing.comments.automationOn') : t('marketing.comments.automationOff')}
          data-testid="inbox-automation-state"
        />
      )}
      <DuncitButton variant="outlined" startIcon={<SettingsIcon />} onClick={() => setSettingsOpen(true)} data-testid="inbox-settings">
        {t('marketing.comments.settings')}
      </DuncitButton>
    </>
  );

  return (
    <Stack spacing={2} sx={{ p: 2 }} data-testid="inbox-page">
      <PageHeader title={t('marketing.chats.commentsTitle')} subtitle={t('marketing.chats.commentsSubtitle')} actions={actions} />
      <RunsGuide
        id={TOUR_ID}
        summary={t('marketing.chats.commentsIntroSummary')}
        steps={[t('marketing.inbox.unifiedIntroStep1'), t('marketing.inbox.unifiedIntroStep2'), t('marketing.inbox.unifiedIntroStep3')]}
        tour={tourSteps(t)}
      />
      {error && <Alert severity="error">{parseApiError(error)}</Alert>}
      <DuncitTabs {...tabs} idPrefix="inbox" variant="scrollable" scrollButtons="auto" />
      <InboxSummaryCards channel={tabs.value} refetchRef={cardsRefetch} />
      <Box {...tabPanelProps('inbox', tabs.value)} data-tour="inbox-table">
        <InboxChannelPanel
          channel={tabs.value}
          view={view}
          accounts={accounts}
          canDelete={canDeleteComments(user?.roles)}
          onOpenComment={setOpenComment}
          onDeleted={refresh}
          refetchRef={tableRefetch}
          toolbarActions={toggle}
        />
      </Box>
      <InboxDrawer
        comment={openComment}
        capabilities={data?.socialReplyCapabilities ?? NO_CAPABILITIES}
        accounts={accounts}
        onClose={() => setOpenComment(null)}
        onChanged={commentChanged}
      />
      {settingsOpen && <CommentSettingsDialog accounts={accounts} onClose={() => setSettingsOpen(false)} />}
    </Stack>
  );
}
