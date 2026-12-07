import { Box, Stack, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import { AskBotPanel } from '@duncit/shell';
import QuestionsTable from './QuestionsTable';
import { OnboardingQuestionForm } from './question-form';
import { useQuestionCrud } from './useQuestionCrud';

/**
 * Onboarding › Onboarding Questions: the team's playbook of what venues, hosts,
 * club admins, brands and freelancers ask before they join, searchable during
 * a call, with the Onboarding AI beside it answering from the same entries.
 * Side by side on a desktop, the AI under the list on a phone.
 */
export default function OnboardingQuestionsPage() {
  const { t } = useTranslation();
  const crud = useQuestionCrud();

  return (
    <Stack spacing={2}>
      <Box>
        <Typography variant="h5" component="h1" sx={{ fontWeight: 700 }}>
          {t('onboarding.onboardingQuestions.title')}
        </Typography>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {t('onboarding.onboardingQuestions.subtitle')}
        </Typography>
      </Box>
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', lg: 'minmax(0, 2fr) minmax(320px, 1fr)' }, alignItems: 'start' }}>
        <QuestionsTable
          refetchRef={crud.refetchRef}
          onEdit={crud.openEdit}
          onDelete={crud.remove}
          toolbarActions={
            <DuncitButton size="small" variant="contained" startIcon={<AddIcon />} onClick={crud.openNew} data-testid="question-new">
              {t('onboarding.onboardingQuestions.newQuestion')}
            </DuncitButton>
          }
        />
        <Box sx={{ position: { lg: 'sticky' }, top: { lg: 16 } }}>
          <AskBotPanel botKey="onboarding" height={600} />
        </Box>
      </Box>
      <OnboardingQuestionForm
        open={crud.open}
        title={crud.editing ? t('onboarding.onboardingQuestions.editTitle') : t('onboarding.onboardingQuestions.newTitle')}
        initialValues={crud.values}
        saving={crud.saving}
        error={crud.error}
        onClose={crud.close}
        onSubmit={crud.submit}
      />
    </Stack>
  );
}
