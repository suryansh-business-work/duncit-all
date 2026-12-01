import { Checkbox, FormControlLabel, Stack } from '@mui/material';
import { Controller, useWatch, type Control } from 'react-hook-form';
import { RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/shell';
import type { AppBuildPlatform } from '../queries';
import { LISTING_LIMITS, type StoreListingValues } from './store-listing.types';

interface Props {
  control: Control<StoreListingValues>;
  platform: AppBuildPlatform;
  /** Whether a reviewer password is stored already: it is never shown, and blank keeps it. */
  passwordSaved: boolean;
}

/** How App Review signs in, and who it asks. */
function AppleReview({ control, passwordSaved }: Readonly<Pick<Props, 'control' | 'passwordSaved'>>) {
  const { t } = useTranslation();
  // Required only while App Review is told it needs an account — the schema says the same.
  const demoRequired = useWatch({ control, name: 'demo_account_required' });
  return (
    <>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
        <RhfTextField control={control} name="review_first_name" label={t('tech.storeListing.reviewFirstName')} required />
        <RhfTextField control={control} name="review_last_name" label={t('tech.storeListing.reviewLastName')} required />
      </Stack>
      <Controller
        control={control}
        name="demo_account_required"
        render={({ field }) => (
          <FormControlLabel
            control={
              <Checkbox
                checked={field.value}
                onChange={(e) => field.onChange(e.target.checked)}
                slotProps={{ input: { 'aria-label': t('tech.storeListing.demoAccountRequired') } }}
                data-testid="store-listing-demo-account-required"
              />
            }
            label={t('tech.storeListing.demoAccountRequired')}
          />
        )}
      />
      <RhfTextField
        control={control}
        name="demo_account_name"
        label={t('tech.storeListing.demoAccountName')}
        hint={t('tech.storeListing.demoAccountNameHint')}
        autoComplete="off"
        required={demoRequired}
      />
      <RhfTextField
        control={control}
        name="demo_account_password"
        label={t('tech.storeListing.demoAccountPassword')}
        hint={passwordSaved ? t('techMobile.demoPasswordSaved') : undefined}
        type="password"
        autoComplete="new-password"
        required={demoRequired && !passwordSaved}
      />
      <RhfTextField
        control={control}
        name="review_notes"
        label={t('tech.storeListing.reviewNotes')}
        hint={t('tech.storeListing.reviewNotesHint', { vars: { max: String(LISTING_LIMITS.review_notes) } })}
        multiline
        minRows={4}
      />
    </>
  );
}

/**
 * Who the store may contact and, for App Review, how it signs in. The demo
 * account is the one Apple's reviewer actually uses: it has to work with a
 * password or a fixed code, because nobody at Apple receives a live WhatsApp OTP.
 */
export default function ReviewFields({ control, platform, passwordSaved }: Readonly<Props>) {
  const { t } = useTranslation();
  const apple = platform === 'IOS';
  return (
    <Stack spacing={2} data-testid="store-listing-review">
      <RhfTextField
        control={control}
        name="contact_email"
        label={t('tech.storeListing.contactEmail')}
        hint={t('tech.storeListing.contactEmailHint')}
        type="email"
        required
      />
      <RhfTextField
        control={control}
        name="contact_phone"
        label={t('tech.storeListing.contactPhone')}
        hint={t('tech.storeListing.contactPhoneHint')}
        type="tel"
        required={apple}
      />
      {apple && <AppleReview control={control} passwordSaved={passwordSaved} />}
    </Stack>
  );
}
