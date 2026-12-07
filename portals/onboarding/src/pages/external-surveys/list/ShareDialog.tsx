import { Alert, Dialog, DialogActions, DialogContent, DialogTitle, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import SurveyLinkField from '../SurveyLinkField';
import type { ExternalSurveyRow } from '../queries';

interface Props {
  survey: ExternalSurveyRow | null;
  onClose: () => void;
}

/** The survey's public link to copy or open; a draft's link is shown with a note that it answers nobody yet. */
export default function ShareDialog({ survey, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Dialog open={survey !== null} onClose={onClose} fullWidth maxWidth="sm" aria-labelledby="external-survey-share-title">
      <DialogTitle id="external-survey-share-title">{t('externalSurveys.share.title')}</DialogTitle>
      {survey && (
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
              {survey.title}
            </Typography>
            <SurveyLinkField url={survey.url} hint={t('externalSurveys.share.trackingHint')} />
            {survey.status !== 'PUBLISHED' && (
              <Alert severity="info" data-testid="share-not-live">
                {t(`externalSurveys.share.state.${survey.status}`)}
              </Alert>
            )}
          </Stack>
        </DialogContent>
      )}
      <DialogActions>
        <DuncitButton onClick={onClose}>{t('shell.common.close')}</DuncitButton>
      </DialogActions>
    </Dialog>
  );
}
