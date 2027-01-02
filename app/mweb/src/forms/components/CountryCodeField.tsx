import { Controller, type Control, type FieldValues, type Path } from 'react-hook-form';
import { Autocomplete, Box, TextField } from '@mui/material';
import { radii } from '@duncit/auth-tokens';
import { COUNTRY_CODES, countryByDial, type CountryCode } from './country-codes';
import { countryFlagUrl } from '../../utils/location-tree';

interface Props<T extends FieldValues> {
  control: Control<T>;
  name: Path<T>;
  label: string;
  disabled?: boolean;
  testId?: string;
  /**
   * The bare dial code, for a row that already has its own label: no box, no
   * icons, `label` becomes the accessible name. The auth joined card uses it.
   */
  inline?: boolean;
}

const matches = (option: CountryCode, query: string) => {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return (
    option.name.toLowerCase().includes(q) ||
    option.dial.includes(q) ||
    option.iso2.includes(q)
  );
};

/**
 * Searchable country-dial-code dropdown bound to react-hook-form. The field
 * stores the dial string (e.g. '+91'); the box can be searched by country name
 * or code. An off-list value is preserved in form state (just not shown).
 *
 * Generic over the form it is bound to: signup and the profile editor both
 * render it, so it cannot name a single values type. Its native twin is
 * app/mobile-app/src/forms/components/CountryCodeField.tsx.
 */
export default function CountryCodeField<T extends FieldValues>({
  control,
  name,
  label,
  disabled,
  testId,
  inline = false,
}: Readonly<Props<T>>) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <Autocomplete
          data-testid={testId}
          options={COUNTRY_CODES}
          value={countryByDial(String(field.value ?? '')) ?? null}
          disabled={disabled}
          getOptionLabel={(option) => option.dial}
          isOptionEqualToValue={(option, value) => option.iso2 === value.iso2}
          filterOptions={(options, state) => options.filter((o) => matches(o, state.inputValue))}
          onChange={(_event, option) => field.onChange(option?.dial ?? '')}
          renderOption={(props, option) => (
            <Box component="li" {...props} key={option.iso2} data-testid={`country-code-option-${option.iso2}`} sx={{ gap: 1 }}>
              <Box
                component="img"
                src={countryFlagUrl(option.iso2)}
                alt=""
                sx={{ width: 22, height: 16, borderRadius: `${radii.xs}px` }}
              />
              {option.name}
              <Box component="span" sx={{ ml: 'auto', color: 'text.secondary' }}>
                {option.dial}
              </Box>
            </Box>
          )}
          disableClearable={inline}
          forcePopupIcon={inline ? false : 'auto'}
          slotProps={inline ? { popper: { style: { width: 280 }, placement: 'bottom-start' } } : undefined}
          renderInput={(params) => (
            <TextField
              {...params}
              variant={inline ? 'standard' : 'outlined'}
              label={inline ? undefined : label}
              onBlur={field.onBlur}
              error={!!fieldState.error}
              helperText={inline ? undefined : (fieldState.error?.message ?? ' ')}
              slotProps={{
                ...params.slotProps,
                input: { ...params.slotProps?.input, ...(inline ? { disableUnderline: true } : {}) },
                htmlInput: {
                  ...params.slotProps?.htmlInput,
                  autoComplete: 'tel-country-code',
                  'aria-label': inline ? label : undefined,
                  'data-testid': testId ? `${testId}-trigger` : undefined,
                },
              }}
            />
          )}
          sx={inline ? { width: 72, flexShrink: 0 } : { minWidth: 132 }}
        />
      )}
    />
  );
}
