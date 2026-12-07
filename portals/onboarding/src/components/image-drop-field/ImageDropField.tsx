import { useRef, useState, type DragEvent } from 'react';
import { Alert, Box, CircularProgress, Stack, Typography } from '@mui/material';
import CloudUploadIcon from '@mui/icons-material/CloudUpload';
import DeleteIcon from '@mui/icons-material/Delete';
import { DuncitButton, DuncitIconButton } from '@duncit/buttons';
import { useImagekitBase64Upload, useUploadCaps } from '@duncit/media-picker';
import { useTranslation } from '@duncit/app-settings';
import { parseApiError } from '@duncit/utils';
import { createLogger, fireAndForget } from '@duncit/logs';

const logger = createLogger('portal');

export interface ImageDropFieldProps {
  /** The stored image URL, or null/'' for none. */
  value: string | null | undefined;
  onChange: (url: string | null) => void;
  /** Names the field for screen readers and above the drop area. */
  label: string;
  /** ImageKit folder the file is filed under. */
  folder: string;
  /** Zod's message for this field, shown under it. */
  error?: string;
  /** Drawn smaller, for an option's picture. */
  compact?: boolean;
  testId?: string;
}

const isImage = (file: File) => file.type.startsWith('image/');

/**
 * Drop an image (or pick one) → ImageKit through the shared upload path → the
 * URL lands in the form. A picture already set shows as a preview with a
 * Remove button. The size cap is the admin's Upload Settings one.
 */
export default function ImageDropField({ value, onChange, label, folder, error, compact = false, testId }: Readonly<ImageDropFieldProps>) {
  const { t } = useTranslation();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const { upload, uploading } = useImagekitBase64Upload();
  const { maxImageBytes } = useUploadCaps('PORTALS');
  const height = compact ? 72 : 140;

  const take = async (file: File | undefined) => {
    if (inputRef.current) inputRef.current.value = '';
    if (!file) return;
    setUploadError(null);
    if (!isImage(file)) return setUploadError(t('externalSurveys.image.notImage'));
    if (file.size > maxImageBytes) {
      return setUploadError(t('externalSurveys.image.tooLarge', { vars: { mb: Math.round(maxImageBytes / (1024 * 1024)) } }));
    }
    try {
      const { url } = await upload(file, { folder });
      onChange(url);
    } catch (cause) {
      setUploadError(parseApiError(cause, t('externalSurveys.image.failed')));
    }
  };

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    // Only files: a question card dragged over the zone is the canvas' business.
    if (!event.dataTransfer.types.includes('Files')) return;
    event.preventDefault();
    event.stopPropagation();
    setDragging(false);
    fireAndForget(take(event.dataTransfer.files[0]), logger, 'image-drop-field', 'drop');
  };

  const onDragOver = (event: DragEvent<HTMLDivElement>) => {
    if (!event.dataTransfer.types.includes('Files')) return;
    event.preventDefault();
    event.stopPropagation();
    setDragging(true);
  };

  const message = uploadError ?? error;
  let borderColor = 'divider';
  if (message) borderColor = 'error.main';
  if (dragging) borderColor = 'primary.main';

  return (
    <Stack spacing={0.5} data-testid={testId}>
      {!compact && (
        <Typography variant="caption" component="div" sx={{ color: 'text.secondary', fontWeight: 600 }}>
          {label}
        </Typography>
      )}
      {/* eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- drag-and-drop target only; the Choose image button inside it does the same by keyboard and touch (WCAG 2.1.1) */}
      <Box
        role="group"
        aria-label={label}
        onDrop={onDrop}
        onDragOver={onDragOver}
        onDragLeave={() => setDragging(false)}
        data-testid={testId ? `${testId}-zone` : undefined}
        sx={{
          position: 'relative',
          height,
          borderRadius: 2,
          border: 2,
          borderStyle: value ? 'solid' : 'dashed',
          borderColor,
          bgcolor: dragging ? 'action.hover' : 'background.default',
          overflow: 'hidden',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          transition: (theme) => theme.transitions.create(['border-color', 'background-color']),
        }}
      >
        {value ? (
          <>
            <Box component="img" src={value} alt={label} sx={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            <DuncitIconButton
              size="small"
              aria-label={t('externalSurveys.image.remove', { vars: { label } })}
              onClick={() => onChange(null)}
              sx={{ position: 'absolute', top: 4, right: 4, bgcolor: 'background.paper', '&:hover': { bgcolor: 'background.paper' } }}
            >
              <DeleteIcon fontSize="small" />
            </DuncitIconButton>
          </>
        ) : (
          <Stack spacing={0.5} sx={{ alignItems: 'center', px: 1, textAlign: 'center' }}>
            {uploading ? <CircularProgress size={24} aria-label={t('externalSurveys.image.uploading')} /> : <CloudUploadIcon color="action" />}
            {!compact && (
              <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                {t('externalSurveys.image.dropHint')}
              </Typography>
            )}
            <DuncitButton size="small" onClick={() => inputRef.current?.click()} disabled={uploading} aria-label={t('externalSurveys.image.pickNamed', { vars: { label } })}>
              {t('externalSurveys.image.pick')}
            </DuncitButton>
          </Stack>
        )}
        <input ref={inputRef} type="file" accept="image/*" hidden onChange={(event) => fireAndForget(take(event.target.files?.[0]), logger, 'image-drop-field', 'pick')} data-testid={testId ? `${testId}-input` : undefined} />
      </Box>
      {message && (
        <Alert severity="error" sx={{ py: 0 }} role="alert">
          {message}
        </Alert>
      )}
    </Stack>
  );
}
