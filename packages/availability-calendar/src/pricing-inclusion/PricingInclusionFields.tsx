import { Controller, useWatch, type Control, type FieldValues, type Path } from 'react-hook-form';
import { Checkbox, FormControlLabel, FormHelperText, Stack, Switch } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { HelpTip } from '@duncit/ui';
import {
  PRICING_INCLUSION_COPY,
  PRICING_INCLUSION_SWITCHES,
  pricingInclusionFollowKey,
  pricingInclusionHintKey,
  type PricingInclusionLevel,
  type PricingInclusionSwitch,
  type VenuePricingInclusionDefaults,
} from '@duncit/utils';

/** `TOut` is whatever the form's resolver transforms the values into — the fields only read and write `T`. */
export interface PricingInclusionFieldsProps<T extends FieldValues, TOut = T> {
  control: Control<T, unknown, TOut>;
  level: PricingInclusionLevel;
  /** What a switch left to follow resolves to today — Finance's defaults. */
  inherited: VenuePricingInclusionDefaults;
  /** Where the switches sit in a larger form (e.g. `pricing_inclusion`); empty = the form's root. */
  prefix?: string;
  /** Prefixes every test id, and keeps the ids of two forms on one page apart. */
  idPrefix: string;
  disabled?: boolean;
}

/**
 * The two venue-offer pricing switches as react-hook-form fields — Venue GST
 * and Duncit commission, each "included in the price" or added on top — with
 * an info button that says why the setting exists and a hint for the position
 * it is in. Below a venue's or host's switch, "Follow …" hands the choice to
 * the level above (the switch then shows what it follows and cannot move);
 * Finance's defaults have nothing above them. Finance, the Venues and Hosts
 * consoles, the Partners console and mWeb draw these; the native app has its
 * Tamagui twin. The values are @duncit/utils `PricingInclusionFormValues`.
 */
export default function PricingInclusionFields<T extends FieldValues, TOut = T>(props: Readonly<PricingInclusionFieldsProps<T, TOut>>) {
  return (
    <Stack spacing={1.5} data-testid={`${props.idPrefix}-switches`}>
      {PRICING_INCLUSION_SWITCHES.map((sw) => (
        <InclusionSwitch key={sw.key} sw={sw} {...props} />
      ))}
    </Stack>
  );
}

function InclusionSwitch<T extends FieldValues, TOut = T>({
  sw,
  control,
  level,
  inherited,
  prefix = '',
  idPrefix,
  disabled = false,
}: Readonly<PricingInclusionFieldsProps<T, TOut> & { sw: PricingInclusionSwitch }>) {
  const { t } = useTranslation();
  const base = prefix ? [prefix, sw.key].join('.') : sw.key;
  const path = (field: 'follow' | 'included') => [base, field].join('.') as Path<T>;
  const followKey = pricingInclusionFollowKey(level);
  const follow = useWatch({ control, name: path('follow') }) === true && followKey !== null;
  const own = useWatch({ control, name: path('included') }) === true;
  const inheritedValue = inherited[sw.defaultKey];
  // A followed switch shows the position it follows, so it never reads "off" when it means "the default".
  const checked = follow ? inheritedValue : own;
  const id = `${idPrefix}-${sw.key}`;
  const hintId = `${id}-hint`;

  return (
    <Stack spacing={0} data-testid={id}>
      <Stack direction="row" sx={{ alignItems: 'center' }}>
        <Controller
          control={control}
          name={path('included')}
          render={({ field }) => (
            <FormControlLabel
              sx={{ mr: 0.5 }}
              control={
                <Switch
                  checked={checked}
                  onChange={(_, value) => field.onChange(value)}
                  onBlur={field.onBlur}
                  disabled={disabled || follow}
                  slotProps={{ input: { 'aria-describedby': hintId } }}
                  data-testid={`${id}-switch`}
                />
              }
              label={t(sw.labelKey)}
            />
          )}
        />
        <HelpTip title={t(sw.infoKey)} label={t(PRICING_INCLUSION_COPY.infoLabel)} />
      </Stack>
      <FormHelperText id={hintId} sx={{ mt: 0, ml: 0 }} data-testid={`${id}-hint`}>
        {t(pricingInclusionHintKey(sw, checked))}
      </FormHelperText>
      {followKey && (
        <Controller
          control={control}
          name={path('follow')}
          render={({ field }) => (
            <FormControlLabel
              control={
                <Checkbox
                  size="small"
                  checked={field.value === true}
                  onChange={(_, value) => field.onChange(value)}
                  onBlur={field.onBlur}
                  disabled={disabled}
                  data-testid={`${id}-follow`}
                />
              }
              label={t(followKey, {
                vars: { value: t(inheritedValue ? PRICING_INCLUSION_COPY.included : PRICING_INCLUSION_COPY.onTop) },
              })}
            />
          )}
        />
      )}
    </Stack>
  );
}
