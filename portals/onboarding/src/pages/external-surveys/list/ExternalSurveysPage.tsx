import { Stack } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import { useNavigate } from 'react-router';
import { DuncitButton } from '@duncit/buttons';
import { PageHeader } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import ExternalSurveysTable from './ExternalSurveysTable';
import ShareDialog from './ShareDialog';
import { useSurveyActions } from './useSurveyActions';

/**
 * Onboarding › Surveys › External Surveys: the surveys answered on duncit.com,
 * by anyone with the link or by people who confirm their email.
 */
export default function ExternalSurveysPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const actions = useSurveyActions();

  return (
    <Stack spacing={2}>
      <PageHeader title={t('externalSurveys.list.title')} subtitle={t('externalSurveys.list.subtitle')} />
      <ExternalSurveysTable
        actions={actions.handlers}
        refetchRef={actions.refetchRef}
        toolbarActions={
          <DuncitButton size="small" variant="contained" startIcon={<AddIcon />} onClick={() => navigate('/surveys/external/new')} data-testid="external-survey-new">
            {t('externalSurveys.list.new')}
          </DuncitButton>
        }
      />
      <ShareDialog survey={actions.sharing} onClose={actions.closeShare} />
    </Stack>
  );
}
