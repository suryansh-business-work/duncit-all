import { useId } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { Alert, Chip, Dialog, DialogContent, DialogTitle, LinearProgress, Stack, Tooltip, Typography } from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import { DuncitIconButton } from '@duncit/buttons';
import { notify } from '@duncit/dialogs';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import { useUserData } from '@duncit/user-context';
import { CommentSettingsForm } from './comment-settings-form';
import { SOCIAL_COMMENT_SETTINGS, UPDATE_SOCIAL_COMMENT_SETTINGS, type SocialCommentSettings, type SocialCommentSettingsInput } from './comments.queries';
import type { CommentAccount } from './queries';
import { canChangeCommentSettings } from './roles';

interface Props {
  accounts: readonly CommentAccount[];
  onClose: () => void;
}

const STATS = [
  { key: 'replied', label: 'marketing.comments.statsReplied' },
  { key: 'deleted', label: 'marketing.comments.statsDeleted' },
  { key: 'waiting', label: 'marketing.comments.statsWaiting' },
  { key: 'left', label: 'marketing.comments.statsLeft' },
  { key: 'failed', label: 'marketing.comments.statsFailed' },
] as const;

/** What the automation did in the last week, beside the rules it did it by. */
function Stats({ stats }: Readonly<{ stats: SocialCommentSettings['stats'] }>) {
  const { t, locale } = useTranslation();
  return (
    <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }} data-testid="comment-settings-stats">
      <Typography variant="subtitle2">{t('marketing.comments.statsTitle')}</Typography>
      {STATS.map(({ key, label }) => (
        <Chip key={key} size="small" variant="outlined" label={`${t(label)}: ${stats[key].toLocaleString(locale)}`} />
      ))}
    </Stack>
  );
}

/**
 * The Comments page's Settings: everyone who works the comments reads them;
 * only a manager saves them — the server refuses anyone else.
 */
export default function CommentSettingsDialog({ accounts, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  const titleId = useId();
  const { user } = useUserData();
  const { data, loading, error } = useQuery<{ socialCommentSettings: SocialCommentSettings }>(SOCIAL_COMMENT_SETTINGS, { fetchPolicy: 'cache-and-network' });
  const [saveMut] = useMutation<{ updateSocialCommentSettings: SocialCommentSettings }>(UPDATE_SOCIAL_COMMENT_SETTINGS);
  const settings = data?.socialCommentSettings;

  const save = async (input: SocialCommentSettingsInput) => {
    try {
      // The page's own "Automation on" reads again with them.
      await saveMut({ variables: { input }, refetchQueries: ['SocialCommentSettings', 'SocialInboxSetup'], awaitRefetchQueries: true });
      notify(t('marketing.comments.saved'), 'success');
    } catch (error_) {
      notify(parseApiError(error_), 'error');
    }
  };

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="md" aria-labelledby={titleId}>
      <DialogTitle id={titleId} component="div">
        <Stack direction="row" spacing={1} sx={{ alignItems: 'flex-start', justifyContent: 'space-between' }}>
          <Stack>
            <Typography variant="h6" component="h2">
              {t('marketing.comments.settingsTitle')}
            </Typography>
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>
              {t('marketing.comments.settingsSubtitle')}
            </Typography>
          </Stack>
          <Tooltip title={t('shell.common.close')}>
            <DuncitIconButton onClick={onClose}>
              <CloseIcon />
            </DuncitIconButton>
          </Tooltip>
        </Stack>
      </DialogTitle>
      <DialogContent>
        <Stack spacing={2} data-testid="comment-settings">
          {loading && !settings && <LinearProgress />}
          {error && <Alert severity="error">{parseApiError(error)}</Alert>}
          {settings && (
            <>
              <Stats stats={settings.stats} />
              <CommentSettingsForm
                // Saved values come back through the refetch; a fresh form starts clean from them.
                key={JSON.stringify({ ...settings, stats: null })}
                settings={settings}
                accounts={accounts}
                canEdit={canChangeCommentSettings(user?.roles)}
                onSubmit={save}
              />
            </>
          )}
        </Stack>
      </DialogContent>
    </Dialog>
  );
}
