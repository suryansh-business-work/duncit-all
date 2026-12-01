import { useQuery } from '@apollo/client/react';
import { Alert, LinearProgress, Stack, Typography } from '@mui/material';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import { DuncitButton } from '@duncit/buttons';
import { DetailsDrawer } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { canEditPost } from '../../publish/post-status';
import { isPlanned, type PlannerPost } from '../planner';
import { SOCIAL_POST_QUALITY, type PostQuality } from '../queries';
import QualityResult from './QualityResult';

interface Props {
  post: PlannerPost;
  minScore: number;
  /** A check of this or other posts is running. */
  checking: boolean;
  onCheck: () => void;
  /** Open the post in the composer with this text. */
  onUseText: (text: string) => void;
  onClose: () => void;
}

/** One post's quality: its last check, whole, and the button that runs it again. */
export default function QualityDrawer({ post, minScore, checking, onCheck, onUseText, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat({ timeZoneAware: true });
  const { data, loading, error } = useQuery<{ socialPostQuality: PostQuality | null }>(SOCIAL_POST_QUALITY, {
    variables: { kind: post.kind, id: post.id },
    fetchPolicy: 'cache-and-network',
  });
  const quality = data?.socialPostQuality;
  const editable = isPlanned(post) && canEditPost(post.status);

  return (
    <DetailsDrawer open title={t('marketing.planner.qualityTitle')} subtitle={post.text.slice(0, 120)} closeLabel={t('shell.common.close')} onClose={onClose}>
      <Stack spacing={2} data-testid="planner-quality-drawer">
        {(loading || checking) && <LinearProgress />}
        {error && <Alert severity="error">{parseApiError(error)}</Alert>}
        {!loading && !error && !quality && (
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {t('marketing.planner.qualityNever')}
          </Typography>
        )}
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
          <DuncitButton variant="outlined" startIcon={<AutoAwesomeIcon />} disabled={checking} onClick={onCheck} data-testid="planner-quality-check">
            {quality ? t('marketing.planner.checkAgain') : t('marketing.planner.checkQuality')}
          </DuncitButton>
          {quality && (
            <Typography variant="caption" sx={{ color: 'text.secondary' }}>
              {t('marketing.planner.checkedAt', { vars: { when: formatDateTime(quality.checked_at) } })}
            </Typography>
          )}
        </Stack>
        {quality && <QualityResult quality={quality} minScore={minScore} onUseText={editable ? onUseText : undefined} />}
      </Stack>
    </DetailsDrawer>
  );
}
