import { useState } from 'react';
import { useFieldArray } from 'react-hook-form';
import { Box, Stack, Typography } from '@mui/material';
import AddPhotoAlternateIcon from '@mui/icons-material/AddPhotoAlternate';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import { DuncitButton } from '@duncit/buttons';
import { bannerKitPhotoEntries } from '@duncit/forms/schemas';
import MediaPickerDialog from '../../../components/MediaPickerDialog';
import { useTranslation } from '../../../i18n/useTranslation';
import BannerKitPhotoRow from './BannerKitPhotoRow';
import type { BannerKitControl, BannerKitPhotoList } from './banner-kit.types';

interface Props {
  control: BannerKitControl;
  list: BannerKitPhotoList;
  label: string;
  hint: string;
  max: number;
  /** The upload folder (`/venues`, `/hosts/photo`). */
  folder: string;
  /** Offered with "Use suggested photos"; omit for a list with nothing on file. */
  suggested?: readonly string[];
}

/**
 * One ordered photo list of the kit — added from the media library (device or
 * stock), each with its caption, moved up and down, removed; or filled in one
 * press from the photos already on file. Never more than `max`.
 */
export default function BannerKitPhotosField({ control, list, label, hint, max, folder, suggested = [] }: Readonly<Props>) {
  const { t } = useTranslation();
  const [picking, setPicking] = useState(false);
  const { fields, append, remove, move, replace } = useFieldArray({ control, name: list });
  const room = max - fields.length;
  const suggestedPhotos = bannerKitPhotoEntries(suggested, max);
  const testId = `banner-kit-${list}`;
  const add = (urls: readonly string[]) => {
    append(bannerKitPhotoEntries(urls, room));
    setPicking(false);
  };

  return (
    <Stack spacing={1} data-testid={testId} component="section" aria-label={label}>
      <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'baseline' }}>
        <Typography variant="subtitle2" component="h3">
          {label}
        </Typography>
        <Typography variant="caption" sx={{ color: 'text.secondary' }} data-testid={`${testId}-count`}>
          {t('shell.bannerKit.photoCount', { vars: { count: fields.length, max } })}
        </Typography>
      </Stack>
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {hint}
      </Typography>
      {fields.length === 0 ? (
        <Typography variant="body2" sx={{ color: 'text.secondary' }} data-testid={`${testId}-empty`}>
          {t('shell.bannerKit.noPhotos')}
        </Typography>
      ) : (
        <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0, display: 'grid', gap: 1 }}>
          {fields.map((field, index) => (
            <BannerKitPhotoRow
              key={field.id}
              control={control}
              list={list}
              index={index}
              url={field.url}
              count={fields.length}
              onMove={move}
              onRemove={remove}
            />
          ))}
        </Box>
      )}
      <Stack direction="row" useFlexGap sx={{ gap: 1, flexWrap: 'wrap' }}>
        <DuncitButton size="small" variant="outlined" startIcon={<AddPhotoAlternateIcon />} disabled={room <= 0} onClick={() => setPicking(true)} data-testid={`${testId}-add`}>
          {t('shell.bannerKit.addPhotos')}
        </DuncitButton>
        {suggestedPhotos.length > 0 && (
          <DuncitButton size="small" startIcon={<AutoAwesomeIcon />} onClick={() => replace(suggestedPhotos)} data-testid={`${testId}-suggested`}>
            {t('shell.bannerKit.useSuggested')}
          </DuncitButton>
        )}
      </Stack>
      {picking && (
        <MediaPickerDialog
          open
          onClose={() => setPicking(false)}
          onPicked={(url: string) => add([url])}
          onPickedMany={add}
          max={room}
          accept="image/*"
          folder={folder}
          title={label}
        />
      )}
    </Stack>
  );
}
