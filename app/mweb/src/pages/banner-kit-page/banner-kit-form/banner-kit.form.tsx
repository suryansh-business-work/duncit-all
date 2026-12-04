import { useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, Stack } from '@mui/material';
import SaveIcon from '@mui/icons-material/Save';
import { DuncitButton } from '@duncit/buttons';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '../../../i18n/useTranslation';
import BannerKitIdentityFields from './BannerKitIdentityFields';
import BannerKitPhotosField from './BannerKitPhotosField';
import BannerKitPreview from './BannerKitPreview';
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
  const { control, handleSubmit, reset } = useForm<BannerKitValues>({
    resolver: zodResolver(schema),
    defaultValues: toBannerKitValues(kit),
    mode: 'onTouched',
  });
  const [saving, setSaving] = useState(false);
  const [outcome, setOutcome] = useState<{ ok: boolean; text: string } | null>(null);
  const folder = BANNER_KIT_FOLDER[entity];
  const isVenue = entity === 'VENUE';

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
    <Stack component="form" noValidate spacing={2.5} onSubmit={submit} data-testid="banner-kit-form">
      <BannerKitIdentityFields control={control} folder={folder} />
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
      <BannerKitPreview entity={entity} name={name} control={control} />
      {outcome && (
        <Alert severity={outcome.ok ? 'success' : 'error'} data-testid={outcome.ok ? 'banner-kit-saved' : 'banner-kit-error'}>
          {outcome.text}
        </Alert>
      )}
      <DuncitButton type="submit" variant="contained" startIcon={<SaveIcon />} loading={saving} sx={{ alignSelf: 'flex-start' }} data-testid="banner-kit-save">
        {t(saving ? 'shell.common.saving' : 'shell.common.save')}
      </DuncitButton>
    </Stack>
  );
}
