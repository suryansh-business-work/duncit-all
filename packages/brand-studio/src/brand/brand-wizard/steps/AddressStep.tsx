import { Box, Stack, Typography } from '@mui/material';
import { RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/app-settings';
import type { BrandStepProps } from './step.types';

/** Step 3 — the registered business address. Warehouses live under Brand settings. */
export default function AddressStep({ control, locked, appLayout }: Readonly<BrandStepProps & { appLayout?: boolean }>) {
  const { t } = useTranslation();
  // The member apps pair the short fields on a phone too; the portal stacks them there.
  const pair = {
    display: 'grid',
    gap: 2,
    alignItems: 'start',
    gridTemplateColumns: { xs: appLayout ? '1fr 1fr' : '1fr', sm: '1fr 1fr' },
  } as const;
  return (
    <Stack spacing={2}>
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        {t('partners.brandWizard.address.intro')}
      </Typography>
      <RhfTextField
        control={control}
        name="address_line1"
        label={t('partners.common.addressLine1')}
        required
        disabled={locked}
        hint={t('partners.brandWizard.address.line1Hint')}
        data-testid="brand-wizard-address-line1"
      />
      <Box sx={pair}>
        <RhfTextField
          control={control}
          name="city"
          label={t('partners.common.city')}
          required
          disabled={locked}
          data-testid="brand-wizard-city"
        />
        <RhfTextField
          control={control}
          name="state"
          label={t('partners.ecommBrandPage.state')}
          required
          disabled={locked}
          data-testid="brand-wizard-state"
        />
      </Box>
      <Box sx={pair}>
        <RhfTextField
          control={control}
          name="postal_code"
          label={t('partners.ecommBrandPage.postalCode')}
          required
          disabled={locked}
          hint={t('partners.brandWizard.address.postalCodeHint')}
          slotProps={{ htmlInput: { inputMode: 'numeric', maxLength: 6 } }}
          data-testid="brand-wizard-postal-code"
        />
        <RhfTextField
          control={control}
          name="country"
          label={t('partners.ecommBrandPage.country')}
          disabled={locked}
          data-testid="brand-wizard-country"
        />
      </Box>
    </Stack>
  );
}
