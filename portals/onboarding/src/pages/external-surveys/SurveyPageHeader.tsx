import { Box, Chip, Skeleton, Stack, Typography } from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import EditIcon from '@mui/icons-material/Edit';
import InboxIcon from '@mui/icons-material/Inbox';
import InsightsIcon from '@mui/icons-material/Insights';
import { Link as RouterLink } from 'react-router';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import { STATUS_COLOR, statusLabel } from './labels';
import type { SurveyHead } from './queries';

interface Props {
  surveyId: string;
  survey: SurveyHead | null | undefined;
  /** Which of the survey's pages this is: its button is left out. */
  current: 'responses' | 'insights';
}

/** A survey page's heading: back to the list, the survey's title and status, and its other pages. */
export default function SurveyPageHeader({ surveyId, survey, current }: Readonly<Props>) {
  const { t } = useTranslation();
  const K = 'externalSurveys.list';
  return (
    <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
        <DuncitButton component={RouterLink} to="/surveys/external" startIcon={<ArrowBackIcon />} size="small">
          {t('externalSurveys.builder.back')}
        </DuncitButton>
        <Box sx={{ flex: { xs: '1 1 100%', sm: 1 }, minWidth: 200 }}>
          <Typography variant="h5" component="h1" sx={{ fontWeight: 700 }}>
            {survey ? survey.title : <Skeleton width={240} />}
          </Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {t(`externalSurveys.${current}.subtitle`)}
          </Typography>
        </Box>
        {survey && <Chip size="small" variant="outlined" color={STATUS_COLOR[survey.status]} label={statusLabel(t, survey.status)} />}
        <DuncitButton component={RouterLink} to={`/surveys/external/${surveyId}/edit`} startIcon={<EditIcon />} size="small">
          {t('shell.common.edit')}
        </DuncitButton>
        {current !== 'responses' && (
          <DuncitButton component={RouterLink} to={`/surveys/external/${surveyId}/responses`} startIcon={<InboxIcon />} size="small">
            {t(`${K}.responses`)}
          </DuncitButton>
        )}
        {current !== 'insights' && (
          <DuncitButton component={RouterLink} to={`/surveys/external/${surveyId}/insights`} startIcon={<InsightsIcon />} size="small">
            {t(`${K}.insights`)}
          </DuncitButton>
        )}
    </Stack>
  );
}
