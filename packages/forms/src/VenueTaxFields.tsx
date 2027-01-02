import { useWatch, type Control, type FieldValues, type Path } from 'react-hook-form';
import { Alert, MenuItem, Stack, Typography } from '@mui/material';
import RhfSwitch from './RhfSwitch';
import RhfTextField from './RhfTextField';
import {
  VENUE_TAX_CATEGORIES,
  VENUE_TAX_SCHEMES,
  venueTaxNotes,
  type VenueTaxRates,
  type VenueTaxValues,
} from './schemas/venue-tax';
import type { Translate } from './schemas/translate';

export interface VenueTaxFieldsProps<T extends FieldValues & VenueTaxValues, TOut = T> {
  control: Control<T, unknown, TOut>;
  t: Translate;
  /** The venue has a GSTIN: only then is there a GST scheme to choose. */
  hasGstin: boolean;
  /** Finance's rates, once the config has answered. */
  rates?: VenueTaxRates | null;
}

/**
 * A venue's GST declaration: its scheme, the kind of business and, for a hotel,
 * the room rate that decides the food GST. The rules are
 * `makeVenueTaxRefinement` from `@duncit/forms/schemas`.
 */
export default function VenueTaxFields<T extends FieldValues & VenueTaxValues, TOut = T>({
  control,
  t,
  hasGstin,
  rates,
}: Readonly<VenueTaxFieldsProps<T, TOut>>) {
  const name = (field: keyof VenueTaxValues) => field as Path<T>;
  const [scheme, category, tariff, optedIn] = useWatch({
    control,
    name: [name('tax_scheme'), name('tax_category'), name('room_tariff'), name('specified_premises_opted_in')],
  }) as unknown as [string, string, number | string, boolean];
  const notes = venueTaxNotes(
    { tax_scheme: scheme, tax_category: category, room_tariff: tariff, specified_premises_opted_in: optedIn },
    hasGstin,
    rates
  );

  return (
    <Stack spacing={1} data-testid="venue-tax-fields">
      <Typography variant="subtitle2" sx={{ fontWeight: 800 }}>
        {t('shell.venueTax.title')}
      </Typography>
      {hasGstin && (
        <RhfTextField
          control={control}
          name={name('tax_scheme')}
          select
          label={t('shell.venueTax.scheme')}
          hint={t('shell.venueTax.schemeHint')}
        >
          {VENUE_TAX_SCHEMES.map((value) => (
            <MenuItem key={value} value={value}>
              {t(`shell.venueTax.schemes.${value}`)}
            </MenuItem>
          ))}
        </RhfTextField>
      )}
      <RhfTextField
        control={control}
        name={name('tax_category')}
        select
        label={t('shell.venueTax.category')}
        hint={t('shell.venueTax.categoryHint')}
      >
        {VENUE_TAX_CATEGORIES.map((value) => (
          <MenuItem key={value} value={value}>
            {t(`shell.venueTax.categories.${value}`)}
          </MenuItem>
        ))}
      </RhfTextField>
      {category === 'HOTEL' && (
        <>
          <RhfTextField
            control={control}
            name={name('room_tariff')}
            type="number"
            label={t('shell.venueTax.roomTariff')}
            hint={t('shell.venueTax.roomTariffHint')}
            slotProps={{ htmlInput: { min: 0, step: 1 } }}
          />
          <RhfSwitch
            control={control}
            name={name('specified_premises_opted_in')}
            label={t('shell.venueTax.optedIn')}
            hint={t('shell.venueTax.optedInHint')}
          />
        </>
      )}
      {notes.map((note) => (
        // Standing advice, not an interruption: announced politely.
        <Alert key={note.key} severity={note.severity} role="status">
          {t(note.key, { vars: note.vars })}
        </Alert>
      ))}
    </Stack>
  );
}
