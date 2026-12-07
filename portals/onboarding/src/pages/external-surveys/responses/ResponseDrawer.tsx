import { useQuery } from '@apollo/client/react';
import { Alert, Box, CircularProgress, Divider, Drawer, Stack, Typography } from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import DeleteIcon from '@mui/icons-material/Delete';
import { DuncitButton, DuncitIconButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import { EXTERNAL_SURVEY_RESPONSE } from '../queries';
import ResponseDetails from './ResponseDetails';

interface Props {
  responseId: string | null;
  onClose: () => void;
  onDelete: (id: string) => void;
}

/** One response in full: who, when, from where, the CRM leads and user it matched, and every answer. */
export default function ResponseDrawer({ responseId, onClose, onDelete }: Readonly<Props>) {
  const { t } = useTranslation();
  const { data, loading, error } = useQuery(EXTERNAL_SURVEY_RESPONSE, {
    variables: { id: responseId ?? '' },
    skip: !responseId,
    fetchPolicy: 'network-only',
  });
  const response = data?.externalSurveyResponse ?? null;

  return (
    <Drawer anchor="right" open={responseId !== null} onClose={onClose} slotProps={{ paper: { sx: { width: { xs: '100%', sm: 480 } } } }}>
      <Stack spacing={2} sx={{ p: 2 }} role="region" aria-labelledby="response-drawer-title">
        <Stack direction="row" sx={{ alignItems: 'center' }}>
          <Typography id="response-drawer-title" variant="h6" component="h2" sx={{ flex: 1 }}>
            {t('externalSurveys.responses.detailTitle')}
          </Typography>
          <DuncitIconButton aria-label={t('shell.common.close')} onClick={onClose}>
            <CloseIcon />
          </DuncitIconButton>
        </Stack>
        <Divider />
        {loading && (
          <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
            <CircularProgress aria-label={t('externalSurveys.responses.loading')} />
          </Box>
        )}
        {error && <Alert severity="error">{t('externalSurveys.responses.loadFailed')}</Alert>}
        {!loading && !error && responseId && !response && <Alert severity="warning">{t('externalSurveys.responses.notFound')}</Alert>}
        {response && (
          <>
            <ResponseDetails response={response} />
            <DuncitButton color="error" variant="outlined" startIcon={<DeleteIcon />} onClick={() => onDelete(response.id)} data-testid="response-delete">
              {t('externalSurveys.responses.delete')}
            </DuncitButton>
          </>
        )}
      </Stack>
    </Drawer>
  );
}
