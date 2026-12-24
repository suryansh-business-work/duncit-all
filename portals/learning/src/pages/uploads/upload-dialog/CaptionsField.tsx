import { Stack, Typography } from '@mui/material';
import ClosedCaptionIcon from '@mui/icons-material/ClosedCaptionOutlined';
import DeleteIcon from '@mui/icons-material/DeleteOutlined';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';
import FilePickButton from './FilePickButton';
import type { CaptionsDraft } from './useCaptionsFile';

interface Props {
  draft: CaptionsDraft | null;
  error: string | null;
  /** The language the captions are saved for, already in words ("English"). */
  languageName: string;
  onFile: (file: File) => void;
  onClear: () => void;
}

/** The subtitle file (SRT or VTT) for the language chosen in the form. */
export default function CaptionsField({ draft, error, languageName, onFile, onClear }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Stack spacing={1}>
      <Typography variant="subtitle2" component="span">
        {t('learning.uploads.fieldCaptions', { vars: { language: languageName } })}
      </Typography>
      <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
        <FilePickButton
          testId="upload-captions"
          label={t(draft ? 'learning.uploads.replaceCaptions' : 'learning.uploads.chooseCaptions')}
          accept=".srt,.vtt,text/vtt"
          startIcon={<ClosedCaptionIcon />}
          onFile={onFile}
        />
        {draft && (
          <DuncitButton variant="text" size="small" color="error" startIcon={<DeleteIcon />} onClick={onClear} data-testid="upload-captions-remove">
            {t('learning.uploads.removeCaptions')}
          </DuncitButton>
        )}
      </Stack>
      {draft && (
        <Typography variant="caption" role="status" sx={{ color: 'text.secondary' }}>
          {draft.fileName}: {t('learning.uploads.captionsReady', { count: draft.cues.length })}
        </Typography>
      )}
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {t('learning.uploads.captionsHint')}
      </Typography>
      {error && (
        <Typography variant="caption" role="alert" sx={{ color: 'error.main' }}>
          {error}
        </Typography>
      )}
    </Stack>
  );
}
