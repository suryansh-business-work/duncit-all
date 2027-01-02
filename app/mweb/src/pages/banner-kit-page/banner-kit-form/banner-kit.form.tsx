import { useEffect, useMemo, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, Box, Stack } from '@mui/material';
import TextFieldsIcon from '@mui/icons-material/TextFields';
import VisibilityIcon from '@mui/icons-material/Visibility';
import SaveIcon from '@mui/icons-material/Save';
import { spacing } from '@duncit/auth-tokens';
import { DuncitButton } from '@duncit/buttons';
import { FLOATING_BAR_BOTTOM, floatingSurfaceSx } from '@duncit/ui/floating-bar';
import { parseApiError } from '@duncit/utils';
import PodAccordion from '../../../components/pod-details/PodAccordion';
import { useTranslation } from '../../../i18n/useTranslation';
import { SURFACE_SX } from '../../../theme';
import BannerKitIdentityFields from './BannerKitIdentityFields';
import BannerKitPhotosField from './BannerKitPhotosField';
import BannerKitPreview from './BannerKitPreview';
import BannerKitWordsFields from './BannerKitWordsFields';
import {
  BANNER_KIT_FOLDER,
  BANNER_KIT_LIMITS,
  makeBannerKitSchema,
  toBannerKitValues,
  type BannerKitEntity,
  type BannerKitValues,
} from './banner-kit.types';
import type { BannerKitData } from '../queries';

export interface BannerKitFormProps {
  entity: BannerKitEntity;
  /** The venue's or the host's name, as the preview shows it. */
  name: string;
  kit: BannerKitData;
  /** Persists the kit; rejects when the server refuses. */
  onSave: (values: BannerKitValues) => Promise<void>;
}

/**
 * A venue's or a host's banner kit with a live look at its slide, checked by
 * the shared schema the Partner app and the native app use. A venue's photos
 * are its space; a host's are portraits plus past-event photos. The server
 * checks every rule again on save.
 */
export default function BannerKitForm({ entity, name, kit, onSave }: Readonly<BannerKitFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => makeBannerKitSchema(t), [t]);
  const { control, handleSubmit, reset, formState } = useForm<BannerKitValues>({
    resolver: zodResolver(schema),
    defaultValues: toBannerKitValues(kit),
    mode: 'onTouched',
  });
  const [saving, setSaving] = useState(false);
  const [outcome, setOutcome] = useState<{ ok: boolean; text: string } | null>(null);
  const folder = BANNER_KIT_FOLDER[entity];
  const isVenue = entity === 'VENUE';
  const [wordsOpen, setWordsOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [tagline, brandColor] = useWatch({ control, name: ['tagline', 'brand_color'] });
  const { errors } = formState;
  // A folded field that fails the check is shown, never left hidden.
  const wordsInvalid = Boolean(errors.tagline ?? errors.bio ?? errors.brand_color);

  // A saved or refreshed kit comes back from the server: show what is stored.
  useEffect(() => reset(toBannerKitValues(kit)), [kit, reset]);

  const submit = handleSubmit(async (values) => {
    setSaving(true);
    setOutcome(null);
    try {
      await onSave(values);
      setOutcome({ ok: true, text: t('shell.bannerKit.saved') });
    } catch (e) {
      setOutcome({ ok: false, text: parseApiError(e) });
    } finally {
      setSaving(false);
    }
  });

  return (
    <Stack component="form" noValidate spacing={2} onSubmit={submit} data-testid="banner-kit-form">
      <Box sx={{ ...SURFACE_SX, p: 2 }}>
        <BannerKitIdentityFields control={control} folder={folder} />
      </Box>
      <Stack spacing={2.5} sx={{ ...SURFACE_SX, p: 2 }}>
        <BannerKitPhotosField
          control={control}
          list="photos"
          label={t(isVenue ? 'shell.bannerKit.venuePhotos' : 'shell.bannerKit.hostPhotos')}
          hint={t(isVenue ? 'shell.bannerKit.venuePhotosHint' : 'shell.bannerKit.hostPhotosHint')}
          max={BANNER_KIT_LIMITS.photos}
          folder={folder}
          suggested={kit.suggested_photos}
        />
        {!isVenue && (
          <BannerKitPhotosField
            control={control}
            list="event_photos"
            label={t('shell.bannerKit.eventPhotos')}
            hint={t('shell.bannerKit.eventPhotosHint')}
            max={BANNER_KIT_LIMITS.eventPhotos}
            folder={folder}
          />
        )}
      </Stack>
      <Box>
        <PodAccordion
          id="banner-kit-words"
          icon={<TextFieldsIcon />}
          title={[
            t('shell.bannerKit.tagline'),
            t('shell.bannerKit.bio'),
            t('shell.bannerKit.brandColor'),
          ].join(', ')}
          hint={[tagline, brandColor].filter(Boolean).join(' · ')}
          expanded={wordsOpen || wordsInvalid}
          onChange={setWordsOpen}
          error={wordsInvalid}
        >
          <BannerKitWordsFields control={control} />
        </PodAccordion>
        <PodAccordion
          id="banner-kit-preview-fold"
          icon={<VisibilityIcon />}
          title={t('shell.bannerKit.preview')}
          expanded={previewOpen}
          onChange={setPreviewOpen}
        >
          <BannerKitPreview entity={entity} name={name} control={control} />
        </PodAccordion>
      </Box>
      <Stack
        spacing={1}
        sx={[floatingSurfaceSx, { position: 'sticky', bottom: FLOATING_BAR_BOTTOM, zIndex: 1, p: `${spacing.md}px` }]}
      >
        {outcome && (
          <Alert
            severity={outcome.ok ? 'success' : 'error'}
            data-testid={outcome.ok ? 'banner-kit-saved' : 'banner-kit-error'}
          >
            {outcome.text}
          </Alert>
        )}
        <DuncitButton
          type="submit"
          variant="contained"
          size="large"
          fullWidth
          startIcon={<SaveIcon />}
          loading={saving}
          data-testid="banner-kit-save"
        >
          {t(saving ? 'shell.common.saving' : 'shell.common.save')}
        </DuncitButton>
      </Stack>
    </Stack>
  );
}
