import { useRef, useState, type ChangeEvent } from 'react';
import { Alert, Box, LinearProgress, Paper, Stack, Typography } from '@mui/material';
import AttachFileIcon from '@mui/icons-material/AttachFile';
import DeleteIcon from '@mui/icons-material/Delete';
import { AiMonitoringChip } from '@duncit/ai-monitoring/mui';
import { DuncitButton, DuncitIconButton } from '@duncit/buttons';
import { fireAndForget, logs } from '@duncit/logs';
import { useImagekitDirectUpload } from '@duncit/media-picker';
import { useTranslation } from '@duncit/shell';
import { parseApiError, waFileProblem, waKindKey, waKindOfFile, WA_MEDIA_ACCEPT, type WaSendKind } from '@duncit/utils';
import MediaPreview from './MediaPreview';

export interface WaMediaValue {
  kind: WaSendKind;
  media_url: string;
  file_name: string;
  mime_type: string;
}

interface Props {
  value: WaMediaValue;
  onChange: (v: WaMediaValue) => void;
  error?: string;
  disabled?: boolean;
}

const NO_FILE: WaMediaValue = { kind: 'TEXT', media_url: '', file_name: '', mime_type: '' };
const FOLDER = 'crm/whatsapp';

/** One file of a WhatsApp message: pick, upload to a public link, preview, remove. No file means a text message. */
export default function WaMediaField({ value, onChange, error, disabled = false }: Readonly<Props>) {
  const { t } = useTranslation();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const { upload, uploading } = useImagekitDirectUpload();
  const [pct, setPct] = useState(0);
  const [problem, setProblem] = useState<string | null>(null);

  const send = async (file: File) => {
    const kind = waKindOfFile(file.type);
    const reason = waFileProblem(file);
    setProblem(reason ? t(reason) : null);
    if (!kind || reason) return;
    setPct(0);
    try {
      const media_url = await upload(file, FOLDER, setPct);
      onChange({ kind, media_url, file_name: file.name, mime_type: file.type });
    } catch (err) {
      logs.portal.crm.error('WaMediaField', 'upload', { error: err });
      setProblem(parseApiError(err, t('crmWaGen.media.failed')));
    }
  };

  const onPick = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (file) fireAndForget(send(file), logs.portal.crm, 'WaMediaField', 'pick');
  };

  const shown = problem ?? error;
  const attachLabel = value.media_url ? t('crmWaGen.media.replace') : t('crmWaGen.media.attach');
  return (
    <Stack spacing={1} data-testid="wa-media-field">
      <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
        <DuncitButton
          size="small"
          variant="outlined"
          startIcon={<AttachFileIcon />}
          disabled={disabled || uploading}
          onClick={() => inputRef.current?.click()}
          data-testid="wa-media-pick"
        >
          {uploading ? t('crmWaGen.media.uploading', { vars: { pct } }) : attachLabel}
        </DuncitButton>
        <AiMonitoringChip />
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
          {t('crmWaGen.media.hint')}
        </Typography>
      </Stack>
      <input
        ref={inputRef}
        type="file"
        accept={WA_MEDIA_ACCEPT}
        hidden
        aria-label={t('crmWaGen.media.attach')}
        onChange={onPick}
        data-testid="wa-media-input"
      />
      {uploading ? <LinearProgress variant="determinate" value={pct} aria-label={t('crmWaGen.media.uploading', { vars: { pct } })} /> : null}
      {value.media_url ? (
        <Paper variant="outlined" sx={{ p: 1.5 }}>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'flex-start' }}>
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <MediaPreview
                kind={value.kind}
                src={value.media_url}
                name={value.file_name}
                alt={t('crmWaGen.media.previewAlt', { vars: { name: value.file_name } })}
              />
              <Typography variant="caption" sx={{ color: 'text.secondary', wordBreak: 'break-word' }}>
                {t('crmWaGen.media.attached', { vars: { kind: t(waKindKey(value.kind)), name: value.file_name } })}
              </Typography>
            </Box>
            <DuncitIconButton
              size="small"
              aria-label={t('crmWaGen.media.remove')}
              disabled={disabled}
              onClick={() => {
                setProblem(null);
                onChange(NO_FILE);
              }}
            >
              <DeleteIcon fontSize="small" />
            </DuncitIconButton>
          </Stack>
        </Paper>
      ) : null}
      {shown ? <Alert severity="error">{shown}</Alert> : null}
    </Stack>
  );
}
