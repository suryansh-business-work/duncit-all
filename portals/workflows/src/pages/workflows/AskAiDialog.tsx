import { Alert, LinearProgress, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import FormDialog from '../../lib/FormDialog';
import RequestForm from './request-form';

interface Props {
  title: string;
  intro: string;
  busy: boolean;
  onClose: () => void;
  onSubmit: (request: string) => Promise<void>;
}

const FORM_ID = 'workflow-request-form';

/** Says in words what a workflow should do; AI draws it as a draft. */
export default function AskAiDialog({ title, intro, busy, onClose, onSubmit }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <FormDialog title={title} formId={FORM_ID} submitLabel={t('workflows.create.aiSubmit')} busy={busy} onClose={onClose}>
      <Stack spacing={2}>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {intro}
        </Typography>
        <RequestForm formId={FORM_ID} onSubmit={({ request }) => onSubmit(request)} />
        {busy ? (
          <Alert severity="info" role="status">
            {t('workflows.create.aiWorking')}
            <LinearProgress sx={{ mt: 1 }} aria-label={t('workflows.create.aiWorking')} />
          </Alert>
        ) : null}
      </Stack>
    </FormDialog>
  );
}
