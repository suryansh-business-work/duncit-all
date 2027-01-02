import { Chip, Stack, Typography } from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import VisibilityIcon from '@mui/icons-material/Visibility';
import SaveIcon from '@mui/icons-material/Save';
import PublishIcon from '@mui/icons-material/Publish';
import { Link as RouterLink } from 'react-router';
import type { ExternalSurveyStatus } from '@duncit/gql-types';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import { STATUS_COLOR, statusLabel } from '../labels';

interface Props {
  /** The saved survey's status; null while it is new. */
  status: ExternalSurveyStatus | null;
  saving: boolean;
  onPreview: () => void;
  onSave: () => void;
  onPublish: () => void;
}

const K = 'externalSurveys.builder';

/**
 * The builder's heading and its buttons. A draft (or a new survey) can be
 * saved as a draft or saved and published; a published or closed one is saved
 * as it stands — publishing and closing it is the list's job.
 */
export default function BuilderToolbar({ status, saving, onPreview, onSave, onPublish }: Readonly<Props>) {
  const { t } = useTranslation();
  const draft = status === null || status === 'DRAFT';
  return (
    <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
      <DuncitButton component={RouterLink} to="/surveys/external" startIcon={<ArrowBackIcon />} size="small">
        {t(`${K}.back`)}
      </DuncitButton>
      <Typography variant="h5" component="h1" sx={{ fontWeight: 700, flex: { xs: '1 1 100%', sm: 1 }, minWidth: 200 }}>
        {status ? t(`${K}.editTitle`) : t(`${K}.newTitle`)}
      </Typography>
      {status && <Chip size="small" variant="outlined" color={STATUS_COLOR[status]} label={statusLabel(t, status)} />}
      <DuncitButton startIcon={<VisibilityIcon />} onClick={onPreview} data-testid="survey-preview-open">
        {t(`${K}.preview.open`)}
      </DuncitButton>
      <DuncitButton variant={draft ? 'outlined' : 'contained'} startIcon={<SaveIcon />} onClick={onSave} disabled={saving} data-testid="survey-save">
        {draft ? t(`${K}.saveDraft`) : t(`${K}.saveChanges`)}
      </DuncitButton>
      {draft && (
        <DuncitButton variant="contained" startIcon={<PublishIcon />} onClick={onPublish} disabled={saving} data-testid="survey-publish">
          {t(`${K}.savePublish`)}
        </DuncitButton>
      )}
    </Stack>
  );
}
