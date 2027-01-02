import { Card, LinearProgress, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import {
  profileCompletion,
  type ProfileForCompletion,
} from './account-edit/completion';
import { useTranslation } from '../../i18n/useTranslation';

export interface CompletionMeterProps {
  profile: ProfileForCompletion;
  /** Opens the editor; offered while something is still missing. */
  onFinish?: () => void;
}

/**
 * How complete the profile is, with the way to finish it. Computes the
 * percentage from the loaded profile via the shared pure helper (RN twin in
 * the mobile CompletionMeter). No backend write.
 */
export default function CompletionMeter({ profile, onFinish }: Readonly<CompletionMeterProps>) {
  const { t } = useTranslation();
  const percent = profileCompletion(profile);

  return (
    <Card data-testid="profile-completion" sx={{ p: 2 }}>
      <Stack direction="row" spacing={1.5} sx={{ justifyContent: 'space-between', alignItems: 'center', mb: 1.5 }}>
        <Typography variant="body2" data-testid="profile-completion-value" sx={{ fontWeight: 700 }}>
          {t('mweb.account.profileComplete', { vars: { percent } })}
        </Typography>
        {percent < 100 && onFinish ? (
          <DuncitButton
            data-testid="profile-completion-finish"
            variant="text"
            size="small"
            onClick={onFinish}
            // Keeps its 44px target without making the row that tall.
            sx={{ minWidth: 0, fontWeight: 700, my: -1.5 }}
          >
            {t('mweb.account.finishProfile')}
          </DuncitButton>
        ) : null}
      </Stack>
      <LinearProgress
        variant="determinate"
        value={percent}
        aria-label={t('mweb.account.profileCompletion')}
        sx={{ height: 6, borderRadius: 999 }}
      />
    </Card>
  );
}
