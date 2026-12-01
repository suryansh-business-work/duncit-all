import { Paper, Stack, Typography } from '@mui/material';
import BlockIcon from '@mui/icons-material/Block';
import SendIcon from '@mui/icons-material/Send';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import type { SocialFollowerSettings } from '../queries';

interface Props {
  count: number;
  settings: Pick<SocialFollowerSettings, 'bulk_enabled' | 'bulk_max'>;
  /** Whether this person may send to several. */
  canManage: boolean;
  onMessage: () => void;
  onDoNotMessage: () => void;
  onClear: () => void;
}

/** What is ticked in the list, and what can be done with it. */
export default function FollowerBulkBar({ count, settings, canManage, onMessage, onDoNotMessage, onClear }: Readonly<Props>) {
  const { t } = useTranslation();
  const none = count === 0;
  const tooMany = count > settings.bulk_max;
  const hint = () => {
    if (!settings.bulk_enabled) return t('marketing.followers.bulkOff');
    return tooMany ? t('marketing.followers.tooManyChosen', { vars: { max: settings.bulk_max } }) : null;
  };
  const why = none ? null : hint();
  return (
    <Paper variant="outlined" sx={{ p: 1.5 }} role="region" aria-label={t('marketing.followers.barLabel')} data-testid="follower-bar">
      <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
        <Typography variant="subtitle2" role="status">
          {none ? t('marketing.followers.noneChosen') : t('marketing.followers.chosen', { vars: { count } })}
        </Typography>
        {canManage && why && (
          <Typography variant="caption" color="warning.main">
            {why}
          </Typography>
        )}
        {!none && (
          <>
            {canManage && (
              <DuncitButton size="small" variant="contained" startIcon={<SendIcon />} disabled={why !== null} onClick={onMessage} data-testid="follower-bulk-message">
                {t('marketing.followers.messageChosen')}
              </DuncitButton>
            )}
            <DuncitButton size="small" startIcon={<BlockIcon />} onClick={onDoNotMessage} data-testid="follower-bulk-block">
              {t('marketing.followers.markDoNotMessage')}
            </DuncitButton>
            <DuncitButton size="small" color="inherit" onClick={onClear}>
              {t('marketing.followers.clearChosen')}
            </DuncitButton>
          </>
        )}
      </Stack>
    </Paper>
  );
}
