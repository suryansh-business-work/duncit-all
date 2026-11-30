import { useEffect, useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, Card, CardContent, Grid, Stack } from '@mui/material';
import { RhfSwitch, RhfTextField } from '@duncit/forms';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import OfferComponentsField from './OfferComponentsField';
import OfferDateField from './OfferDateField';
import {
  OFFER_LIMITS,
  isPromiseFixed,
  makeOfferSchema,
  toOfferInput,
  toOfferValues,
  type OfferFormProps,
  type OfferFormValues,
} from './offer.types';

/**
 * Create or edit one campaign: its name and description, what Duncit gives up,
 * on how many pods each member may use it, and the days it runs. Once it is
 * published, what members were promised can no longer be changed here.
 */
export default function OfferForm({ offer, busy, readOnly = false, errorMessage, onSubmit, onCancel }: Readonly<OfferFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => makeOfferSchema(t, offer), [t, offer]);
  const { control, handleSubmit, reset } = useForm<OfferFormValues>({
    defaultValues: toOfferValues(offer),
    resolver: zodResolver(schema),
    mode: 'onBlur',
  });
  useEffect(() => reset(toOfferValues(offer)), [offer, reset]);
  const locked = readOnly || offer?.status === 'ENDED';
  const fixed = locked || isPromiseFixed(offer);

  return (
    <form noValidate onSubmit={handleSubmit((values) => onSubmit(toOfferInput(values, offer)))} data-testid="offer-form">
      <Card variant="outlined">
        <CardContent>
          <Stack spacing={2}>
            {errorMessage && <Alert severity="error">{errorMessage}</Alert>}
            {fixed && !locked && <Alert severity="info">{t('loyalty.commissionOffers.promiseFixed')}</Alert>}
            <RhfTextField
              control={control}
              name="name"
              label={t('loyalty.commissionOffers.nameLabel')}
              hint={t('loyalty.commissionOffers.nameHint')}
              required
              disabled={locked}
              slotProps={{ htmlInput: { maxLength: OFFER_LIMITS.nameMax } }}
              data-testid="offer-name"
            />
            <RhfTextField
              control={control}
              name="description"
              label={t('loyalty.commissionOffers.descriptionLabel')}
              hint={t('loyalty.commissionOffers.descriptionHint')}
              multiline
              minRows={2}
              disabled={locked}
              slotProps={{ htmlInput: { maxLength: OFFER_LIMITS.descriptionMax } }}
              data-testid="offer-description"
            />
            <Grid container spacing={2}>
              <Grid size={{ xs: 12, sm: 6 }}>
                <RhfTextField
                  control={control}
                  name="discount_pct"
                  label={t('loyalty.commissionOffers.discountLabel')}
                  hint={t('loyalty.commissionOffers.discountHint')}
                  required
                  inputMode="numeric"
                  disabled={fixed}
                  data-testid="offer-discount"
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                <RhfTextField
                  control={control}
                  name="pods_per_member"
                  label={t('loyalty.commissionOffers.podsLabel')}
                  hint={t('loyalty.commissionOffers.podsHint')}
                  required
                  inputMode="numeric"
                  disabled={locked}
                  data-testid="offer-pods"
                />
              </Grid>
            </Grid>
            <OfferComponentsField control={control} disabled={fixed} />
            <Grid container spacing={2}>
              <Grid size={{ xs: 12, sm: 6 }}>
                <OfferDateField
                  control={control}
                  name="starts_on"
                  label={t('loyalty.commissionOffers.startLabel')}
                  hint={t('loyalty.commissionOffers.startHint')}
                  disabled={fixed}
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                <OfferDateField
                  control={control}
                  name="ends_on"
                  label={t('loyalty.commissionOffers.endLabel')}
                  hint={t('loyalty.commissionOffers.endHint')}
                  disabled={locked}
                />
              </Grid>
            </Grid>
            <RhfSwitch
              control={control}
              name="notify_email"
              label={t('loyalty.commissionOffers.notifyEmail')}
              hint={t('loyalty.commissionOffers.notifyEmailHint')}
              disabled={locked}
            />
            <RhfSwitch
              control={control}
              name="notify_whatsapp"
              label={t('loyalty.commissionOffers.notifyWhatsapp')}
              hint={t('loyalty.commissionOffers.notifyWhatsappHint')}
              disabled={locked}
            />
            {!locked && (
              <Stack direction="row" spacing={1.5} sx={{ justifyContent: 'flex-end' }}>
                <DuncitButton onClick={onCancel} disabled={busy}>
                  {t('loyalty.commissionOffers.cancel')}
                </DuncitButton>
                <DuncitButton type="submit" variant="contained" loading={busy} data-testid="offer-save">
                  {offer ? t('loyalty.commissionOffers.save') : t('loyalty.commissionOffers.saveDraft')}
                </DuncitButton>
              </Stack>
            )}
          </Stack>
        </CardContent>
      </Card>
    </form>
  );
}
