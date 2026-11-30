import { useRef, useState, type DragEvent, type KeyboardEvent } from 'react';
import { Box, Typography } from '@mui/material';
import CloudUploadIcon from '@mui/icons-material/CloudUpload';
import { ATTACHMENT_ACCEPT_ALL } from '@duncit/media-picker';
import { useTranslation } from '@duncit/shell';

/** Every kind a person may send from here: the support set, plus audio and archives. */
const ANY_FILE = `${ATTACHMENT_ACCEPT_ALL},audio/*,.zip`;

/** Drop files here, or press it (mouse, Enter or Space) to choose them. */
export default function UploadDropZone({ onFiles }: Readonly<{ onFiles: (files: File[]) => void }>) {
  const { t } = useTranslation();
  const input = useRef<HTMLInputElement | null>(null);
  const [over, setOver] = useState(false);

  const drop = (event: DragEvent) => {
    event.preventDefault();
    setOver(false);
    const files = Array.from(event.dataTransfer.files);
    if (files.length) onFiles(files);
  };
  const press = (event: KeyboardEvent) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    input.current?.click();
  };

  // The input is beside the zone, not in it: a click on it must not bubble back
  // into the zone and open the picker twice.
  return (
    <>
      <Box
        role="button"
        tabIndex={0}
        aria-label={t('uploads.upload.dropLabel')}
        data-testid="uploads-drop-zone"
        onClick={() => input.current?.click()}
        onKeyDown={press}
        onDragOver={(event) => {
          event.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={drop}
        sx={{
          p: { xs: 2.5, md: 4 },
          textAlign: 'center',
          cursor: 'pointer',
          border: 2,
          borderStyle: 'dashed',
          borderRadius: 2,
          borderColor: over ? 'primary.main' : 'divider',
          bgcolor: over ? 'action.hover' : 'transparent',
          '&:focus-visible': { outline: 2, outlineColor: 'primary.main', outlineStyle: 'solid' },
        }}
      >
        <CloudUploadIcon color="primary" fontSize="large" aria-hidden />
        <Typography variant="subtitle1">{t('uploads.upload.dropTitle')}</Typography>
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
          {t('uploads.upload.deviceHint')}
        </Typography>
      </Box>
      <input
          ref={input}
          type="file"
          hidden
          multiple
          accept={ANY_FILE}
          data-testid="uploads-file-input"
          onChange={(event) => {
            const files = Array.from(event.target.files ?? []);
            event.target.value = '';
            if (files.length) onFiles(files);
          }}
        />
    </>
  );
}
