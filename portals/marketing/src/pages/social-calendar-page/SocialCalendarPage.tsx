import { useState } from 'react';
import { Alert, Box, LinearProgress, Stack } from '@mui/material';
import LinkIcon from '@mui/icons-material/Link';
import SettingsIcon from '@mui/icons-material/Settings';
import { DuncitButton } from '@duncit/buttons';
import { PageHeader } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import { useSocialSetup } from '../social-accounts-page/useSocialSetup';
import PublishTab from '../social-accounts-page/publish/PublishTab';
import ComposerDialog, { type ComposerRequest } from '../social-accounts-page/publish/ComposerDialog';
import PostDetailDrawer from '../social-accounts-page/posts/PostDetailDrawer';
import CalendarSettingsDrawer from './CalendarSettingsDrawer';
import ConnectAccountsDrawer from './ConnectAccountsDrawer';
import ConnectPicker from '../social-accounts-page/accounts/ConnectPicker';
import PlatformFilter from './PlatformFilter';
import { usePlatformParam } from './usePlatformParam';

/**
 * Marketing → Social Calendar: the Social Accounts publishing calendar on a
 * page of its own, Buffer-style. Press a date to write a post for it, post now
 * or schedule it to Instagram, Facebook, LinkedIn, X and YouTube, and switch
 * to the Queue / Drafts / Sent lists. `?platform=` narrows the calendar and
 * every list to one network. The accounts it posts to are connected, and the
 * calendar's own settings changed, from drawers without leaving the page.
 */
export default function SocialCalendarPage() {
  const { t } = useTranslation();
  const { providers, accounts, loading, error, reload } = useSocialSetup();
  const { platform, choosePlatform } = usePlatformParam();
  const [composer, setComposer] = useState<ComposerRequest | null>(null);
  const [openPostId, setOpenPostId] = useState<string | null>(null);
  const [accountsOpen, setAccountsOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const openAccounts = () => setAccountsOpen(true);

  const headerButtons = (
    <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
      <DuncitButton variant="outlined" startIcon={<SettingsIcon />} onClick={() => setSettingsOpen(true)} data-testid="social-calendar-settings">
        {t('marketing.planner.settings')}
      </DuncitButton>
      <DuncitButton variant="outlined" startIcon={<LinkIcon />} onClick={openAccounts} data-testid="social-calendar-connect">
        {t('marketing.socialCalendar.connectAccounts')}
      </DuncitButton>
    </Stack>
  );

  return (
    <Box sx={{ p: 2 }} data-testid="social-calendar-page">
      <PageHeader
        title={t('marketing.socialCalendar.title')}
        subtitle={t('marketing.socialCalendar.subtitle')}
        actions={headerButtons}
        sx={{ mb: 2 }}
      />
      {loading && <LinearProgress sx={{ mb: 2 }} />}
      {error && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {parseApiError(error)}
        </Alert>
      )}
      {!loading && !error && accounts.length === 0 && (
        <Alert
          severity="info"
          sx={{ mb: 2 }}
          action={
            <DuncitButton color="inherit" size="small" onClick={openAccounts}>
              {t('marketing.socialCalendar.connectAccounts')}
            </DuncitButton>
          }
        >
          {t('marketing.socialCalendar.noAccounts')}
        </Alert>
      )}

      <PlatformFilter value={platform} onChange={choosePlatform} />
      <PublishTab platform={platform} onCompose={setComposer} onOpenPost={setOpenPostId} />

      <ComposerDialog request={composer} accounts={accounts} onClose={() => setComposer(null)} />
      <PostDetailDrawer postId={openPostId} onClose={() => setOpenPostId(null)} />
      {/* A connect started from the drawer comes back here with the accounts to pick. */}
      <ConnectPicker onDone={reload} />
      <ConnectAccountsDrawer
        open={accountsOpen}
        providers={providers}
        accounts={accounts}
        onChanged={reload}
        onClose={() => setAccountsOpen(false)}
      />
      <CalendarSettingsDrawer open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </Box>
  );
}
