import { useState } from 'react';
import { Box, FormHelperText, Stack, Typography } from '@mui/material';
import AddPhotoAlternateOutlinedIcon from '@mui/icons-material/AddPhotoAlternateOutlined';
import AddIcon from '@mui/icons-material/Add';
import CloseIcon from '@mui/icons-material/Close';
import VideocamIcon from '@mui/icons-material/Videocam';
import { radii } from '@duncit/auth-tokens';
import { DuncitRoundButton } from '@duncit/buttons';
import { coverSearchTerm, isVideoUrl, pickerBatchSize } from '@duncit/utils';
import MediaPickerDialog from '../../../../components/MediaPickerDialog';
import MediaEmptyState from './MediaEmptyState';
import { requiredLabel } from '../../../../forms/components/requiredLabel';
import { useTranslation } from '../../../../i18n/useTranslation';


const splitLines = (text: string) =>
  text
    .split('\n')
    .map((item) => item.trim())
    .filter(Boolean);

interface Props {
  value: string;
  onChange: (text: string) => void;
  error?: string;
  label?: string;
  required?: boolean;
  folder?: string;
  /**
   * The sub-category the host already picked. The cover picker opens on a
   * Pexels search for it instead of a blank box — the form knows the answer, so
   * making the user type it is work for nothing.
   */
  subCategoryName?: string | null;
  /**
   * Hard ceiling on the field. Only the COVER sets one — the edit-time media
   * list and the post-pod photo list were never capped, and capping them
   * because the cover is capped would take a feature away.
   */
  maxImages?: number;
  /**
   * Offer the device alone — no stock library. Set where the answer has to be
   * a real photograph of something that happened (a pod's own media).
   */
  deviceOnly?: boolean;
  /** The picker dialog's heading — a field that is not pod media names itself. */
  pickerTitle?: string;
  /** Crop preset every device image is cut to; the pod cover passes its shape. */
  cropKey?: string;
  /** `button`: the empty field is one full-width button that carries the label. */
  appearance?: 'button';
}

/** Pod media — a dashed upload dropzone (empty state) that opens the shared
 * MediaPickerDialog (device + Pexels); picked URLs render as a thumbnail strip
 * with an add-more tile. Controlled by media_text (URLs joined by newlines),
 * so create-pod and the host Edit Pod dialog share it (B3-9 dynamic pattern). */
export default function MediaUrlsField({
  value,
  onChange,
  error,
  label,
  required = true,
  folder = '/pods',
  subCategoryName,
  maxImages,
  deviceOnly = false,
  pickerTitle,
  cropKey,
  appearance,
}: Readonly<Props>) {
  const asButton = appearance === 'button';
  const [pickerOpen, setPickerOpen] = useState(false);
  const { t } = useTranslation();
  const fieldLabel = label ?? t('mweb.createPod.coverImageLabel');
  const urls = splitLines(value ?? '');
  const addUrl = (url: string) => onChange([...urls, url].join('\n'));
  const addUrls = (picked: string[]) => {
    const fresh = picked.filter((url) => !urls.includes(url));
    if (fresh.length === 0) return;
    onChange([...urls, ...fresh].join('\n'));
  };
  // How many ONE open may return. Five is a batch size everywhere; it only
  // becomes a ceiling on a field that asked for one.
  const slotsLeft = pickerBatchSize(urls.length, maxImages);
  const full = maxImages !== undefined && slotsLeft === 0;
  const removeUrl = (url: string) => onChange(urls.filter((item) => item !== url).join('\n'));
  const openPicker = () => setPickerOpen(true);
  const openOnKey = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      openPicker();
    }
  };

  return (
    <Box data-testid="media">
      {asButton ? null : (
        <Typography variant="subtitle2" component="div">
          {requiredLabel(fieldLabel, required)}
        </Typography>
      )}
      {urls.length === 0 ? (
        <MediaEmptyState buttonLabel={asButton ? fieldLabel : undefined} error={Boolean(error)} onOpen={openPicker} />
      ) : (
        <Stack direction="row" sx={{ mt: 1, flexWrap: 'wrap', gap: 1 }}>
          {urls.map((url) => (
            <Box key={url} data-testid={`media-thumb-${url}`} sx={{ position: 'relative', width: 88, height: 88, borderRadius: `${radii.xs}px`, overflow: 'hidden', bgcolor: 'action.hover', display: 'grid', placeItems: 'center' }}>
              {isVideoUrl(url) ? (
                <VideocamIcon color="action" />
              ) : (
                <Box component="img" src={url} alt={t('mweb.createPod.mediaAlt')} sx={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              )}
              <DuncitRoundButton
                data-testid={`media-remove-${url}`}
                size="small"
                tone="overlay"
                aria-label={t('mweb.createPod.removeMedia')}
                onClick={() => removeUrl(url)}
                sx={{ position: 'absolute', top: 2, right: 2 }}
              >
                <CloseIcon />
              </DuncitRoundButton>
            </Box>
          ))}
          <Box
            data-testid="media-upload-add"
            role="button"
            tabIndex={0}
            aria-label={t('mweb.createPod.addMedia')}
            onClick={full ? undefined : openPicker}
            onKeyDown={full ? undefined : openOnKey}
            sx={{ cursor: 'pointer', width: 88, height: 88, borderRadius: `${radii.xs}px`, border: '2px dashed', borderColor: 'divider', display: 'grid', placeItems: 'center', color: 'text.secondary', '&:hover': { borderColor: 'primary.main', color: 'primary.main' } }}
          >
            <AddIcon />
          </Box>
        </Stack>
      )}
      {error && <FormHelperText data-testid="media_text-error" error>{error}</FormHelperText>}
      {full && (
        <FormHelperText>
          {t('mweb.createPod.mediaMaxHint', { vars: { max: maxImages } })}
        </FormHelperText>
      )}
      <MediaPickerDialog
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        folder={folder}
        surface="MWEB"
        title={pickerTitle ?? t('mweb.createPod.addPodMedia')}
        // The cover is a wide banner, and a pod is a group activity — so the
        // search opens on landscape photos of people doing this category.
        seedQuery={coverSearchTerm(subCategoryName)}
        orientation="landscape"
        max={slotsLeft}
        deviceOnly={deviceOnly}
        cropKey={cropKey}
        onPicked={addUrl}
        onPickedMany={addUrls}
      />
    </Box>
  );
}
