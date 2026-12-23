import { useEffect, useMemo } from 'react';
import { useForm, type FieldErrors, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';
import { DuncitTabs, useTabParam, type DuncitTabItem } from '@duncit/tabs';
import CopyFields from './CopyFields';
import ScreenshotFields from './ScreenshotFields';
import ReviewFields from './ReviewFields';
import ManualChecklist from './ManualChecklist';
import ListingPreview from './ListingPreview';
import type { AppBuildPlatform } from '../queries';
import type { MobileApp } from '../../mobile-apps/queries';
import {
  sectionOf,
  storeListingSchema,
  toFormValues,
  type ListingSection,
  type StoreListing,
  type StoreListingMessages,
  type StoreListingValues,
} from './store-listing.types';

interface Props {
  app: MobileApp;
  platform: AppBuildPlatform;
  listing: StoreListing;
  categories: string[];
  busy: boolean;
  onSubmit: (values: StoreListingValues) => void;
}

type Translate = ReturnType<typeof useTranslation>['t'];

const sections = (t: Translate): DuncitTabItem<ListingSection>[] => [
  { value: 'copy', label: t('tech.storeListing.tabCopy') },
  { value: 'screenshots', label: t('tech.storeListing.tabScreenshots') },
  { value: 'review', label: t('tech.storeListing.tabReview') },
  { value: 'preview', label: t('techMobile.listingPreview') },
  { value: 'checklist', label: t('tech.storeListing.tabChecklist') },
];

const makeMessages = (t: Translate): StoreListingMessages => ({
  required: t('tech.storeListing.required'),
  tooLong: (max) => t('tech.storeListing.tooLong', { vars: { max: String(max) } }),
  copyrightNoUrl: t('tech.storeListing.copyrightNoUrl'),
  invalidUrl: t('tech.storeListing.invalidUrl'),
  invalidEmail: t('tech.storeListing.invalidEmail'),
  invalidPhone: t('tech.storeListing.invalidPhone'),
  tooFewImages: (min) => t('tech.storeListing.tooFewImages', { vars: { min: String(min) } }),
  tooManyImages: (max) => t('tech.storeListing.tooManyImages', { vars: { max: String(max) } }),
});

/**
 * One form across its tabs. Values live in react-hook-form whichever tab is
 * showing, so switching tabs loses nothing, and a save refused by validation
 * opens the tab that holds the first error rather than failing silently.
 */
export default function StoreListingForm({ app, platform, listing, categories, busy, onSubmit }: Readonly<Props>) {
  const { t } = useTranslation();
  const schema = useMemo(
    () =>
      storeListingSchema(makeMessages(t), {
        platform,
        supportsTablet: app.supports_tablet,
        passwordSaved: listing.has_demo_password,
      }),
    [t, platform, app.supports_tablet, listing.has_demo_password]
  );
  const { control, handleSubmit, reset, watch, formState } = useForm<StoreListingValues, any, StoreListingValues>({
    defaultValues: toFormValues(listing, schema),
    resolver: zodResolver(schema) as unknown as Resolver<StoreListingValues, any, StoreListingValues>,
    mode: 'all',
  });
  const tabs = useTabParam<ListingSection>({ items: sections(t), fallback: 'copy' });
  const isDirty = formState.isDirty;
  const currentCategory = watch('primary_category');

  // Server round-trips (load + save) re-arm the form with what is now stored.
  useEffect(() => {
    reset(toFormValues(listing, schema));
  }, [listing, schema, reset]);

  const onInvalid = (errors: FieldErrors<StoreListingValues>) => {
    const first = Object.keys(errors)[0] as keyof StoreListingValues | undefined;
    if (first) tabs.onChange(sectionOf(first));
  };

  let body = <ManualChecklist platform={platform} />;
  if (tabs.value === 'copy') {
    body = <CopyFields control={control} platform={platform} categories={categories} currentCategory={currentCategory} />;
  } else if (tabs.value === 'screenshots') {
    body = <ScreenshotFields control={control} platform={platform} supportsTablet={app.supports_tablet} />;
  } else if (tabs.value === 'review') {
    body = <ReviewFields control={control} platform={platform} passwordSaved={listing.has_demo_password} />;
  } else if (tabs.value === 'preview') {
    body = <ListingPreview control={control} platform={platform} />;
  }

  return (
    <form onSubmit={handleSubmit(onSubmit, onInvalid)} noValidate data-testid="store-listing-form">
      <Stack spacing={2.5}>
        <DuncitTabs {...tabs} />
        {body}
        <Stack direction="row" useFlexGap sx={{ justifyContent: 'flex-end', alignItems: 'center', gap: 1.5 }}>
          {isDirty && (
            <Typography variant="caption" role="status" sx={{ color: 'warning.main' }} data-testid="store-listing-unsaved">
              {t('techMobile.unsaved')}
            </Typography>
          )}
          <DuncitButton type="submit" variant="contained" loading={busy} data-testid="store-listing-save">
            {busy ? t('tech.storeListing.saving') : t('tech.storeListing.save')}
          </DuncitButton>
        </Stack>
      </Stack>
    </form>
  );
}
