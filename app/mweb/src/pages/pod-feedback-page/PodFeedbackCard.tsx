import { Alert, Card, CardContent, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import {
  canSubmitPodFeedback,
  type PodFeedbackAspect,
  type PodFeedbackScores,
} from '@duncit/utils';
import PinnedBottomBar, { PINNED_BAR_ROOM } from '../../components/PinnedBottomBar';
import PodFeedbackFields from '../../components/pod-feedback/PodFeedbackFields';
import { useTranslation } from '../../i18n/useTranslation';

interface Props {
  podTitle: string;
  /** True once this guest has rated the pod — the form opens on their answers. */
  rated: boolean;
  aspects: readonly PodFeedbackAspect[];
  scores: PodFeedbackScores;
  onScore: (aspect: PodFeedbackAspect, value: number) => void;
  message: string;
  onMessage: (value: string) => void;
  saving: boolean;
  failed: boolean;
  saved: boolean;
  onSubmit: () => void;
  onLeave: () => void;
}

/** The rating form as a page — the same questions the after-the-pod pop-up asks,
 * for a guest who arrived on the link their host shared. */
export default function PodFeedbackCard({
  podTitle,
  rated,
  aspects,
  scores,
  onScore,
  message,
  onMessage,
  saving,
  failed,
  saved,
  onSubmit,
  onLeave,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const submitLabel = rated ? t('mweb.podFeedback.update') : t('mweb.podFeedback.submit');
  const busyLabel = rated ? t('mweb.podFeedback.updating') : t('mweb.podFeedback.submitting');

  return (
    <>
      <Card data-testid="pod-feedback-card" sx={{ mb: PINNED_BAR_ROOM }}>
        <CardContent sx={{ p: 2 }}>
          <Stack spacing={1.5}>
            <Typography component="h1" sx={{ fontSize: 20, fontWeight: 600, lineHeight: 1.25 }}>
              {t('mweb.podFeedback.title', { vars: { title: podTitle } })}
            </Typography>
            <Typography variant="body2" sx={{
              color: "text.secondary"
            }}>
              {t('mweb.podFeedback.subtitle')}
            </Typography>
            {rated && (
              <Alert severity="info" data-testid="pod-feedback-already-rated">
                {t('mweb.podFeedback.alreadyRated')}
              </Alert>
            )}

            <PodFeedbackFields
              aspects={aspects}
              scores={scores}
              onScore={onScore}
              message={message}
              onMessage={onMessage}
            />
          </Stack>
        </CardContent>
      </Card>
      <PinnedBottomBar testId="pod-feedback-bar">
        <Stack spacing={1} sx={{ flex: 1, minWidth: 0 }}>
          {failed && (
            <Alert severity="error" data-testid="pod-feedback-error">
              {t('mweb.podFeedback.failed')}
            </Alert>
          )}
          {saved && (
            <Alert severity="success" data-testid="pod-feedback-saved">
              {t('mweb.podFeedback.saved')}
            </Alert>
          )}
          <Stack direction="row" spacing={1}>
            <DuncitButton
              variant="outlined"
              onClick={onLeave}
              data-testid="pod-feedback-skip"
              sx={{ minHeight: 44, flex: 1 }}
            >
              {saved ? t('mweb.podFeedback.done') : t('mweb.podFeedback.close')}
            </DuncitButton>
            <DuncitButton
              variant="contained"
              disabled={!canSubmitPodFeedback(scores) || saving}
              onClick={onSubmit}
              data-testid="pod-feedback-submit"
              sx={{ minHeight: 44, flex: 1 }}
            >
              {saving ? busyLabel : submitLabel}
            </DuncitButton>
          </Stack>
        </Stack>
      </PinnedBottomBar>
    </>
  );
}
