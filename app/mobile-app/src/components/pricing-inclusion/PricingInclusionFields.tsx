import {
  useController,
  useWatch,
  type Control,
  type FieldValues,
  type Path,
} from 'react-hook-form';
import { YStack } from 'tamagui';
import {
  PRICING_INCLUSION_COPY,
  PRICING_INCLUSION_SWITCHES,
  pricingInclusionFollowKey,
  pricingInclusionHintKey,
  type PricingInclusionLevel,
  type PricingInclusionSwitch,
  type VenuePricingInclusionDefaults,
} from '@duncit/utils';

import { InfoTip } from '@/components/InfoTip';
import { ToggleRow } from '@/components/ToggleRow';
import { FormCheckbox } from '@/forms/components/FormCheckbox';
import { useTranslation } from '@/hooks/useTranslation';

export interface PricingInclusionFieldsProps<T extends FieldValues> {
  control: Control<T>;
  level: PricingInclusionLevel;
  /** What a switch left to follow resolves to today — Finance's defaults. */
  inherited: VenuePricingInclusionDefaults;
  /** Where the switches sit in a larger form (e.g. `pricing_inclusion`); empty = the form's root. */
  prefix?: string;
  /** Prefixes every test id, and keeps the ids of two forms on one screen apart. */
  testID: string;
  disabled?: boolean;
}

/**
 * The two venue-offer pricing switches as react-hook-form fields — Venue GST
 * and Duncit commission, each "included in the price" or added on top — with
 * an info button that says why the setting exists and a hint for the position
 * it is in. Below a venue's or host's switch, "Follow …" hands the choice to
 * the level above (the switch then shows what it follows and cannot move);
 * Finance's defaults have nothing above them. The Tamagui twin of
 * @duncit/availability-calendar `PricingInclusionFields` (rule 29); the values
 * are @duncit/utils `PricingInclusionFormValues`.
 */
export function PricingInclusionFields<T extends FieldValues>(
  props: Readonly<PricingInclusionFieldsProps<T>>,
) {
  return (
    <YStack gap={16} testID={`${props.testID}-switches`}>
      {PRICING_INCLUSION_SWITCHES.map((sw) => (
        <InclusionSwitch key={sw.key} sw={sw} {...props} />
      ))}
    </YStack>
  );
}

function InclusionSwitch<T extends FieldValues>({
  sw,
  control,
  level,
  inherited,
  prefix = '',
  testID,
  disabled = false,
}: Readonly<PricingInclusionFieldsProps<T> & { sw: PricingInclusionSwitch }>) {
  const { t } = useTranslation();
  // The shared metadata names the field; RHF's generic path type cannot follow a built string.
  const path = (field: 'follow' | 'included') =>
    [prefix ? [prefix, sw.key].join('.') : sw.key, field].join('.') as Path<T>;
  const followKey = pricingInclusionFollowKey(level);
  // The checkbox below owns the `follow` field; the switch only reads it.
  const follow = useWatch({ control, name: path('follow') }) === true && followKey !== null;
  const { field: includedField } = useController({ control, name: path('included') });
  const inheritedValue = inherited[sw.defaultKey];
  // A followed switch shows the position it follows, so it never reads "off" when it means "the default".
  const checked = follow ? inheritedValue : includedField.value === true;
  const id = `${testID}-${sw.key}`;

  return (
    <YStack gap={2} testID={id}>
      <ToggleRow
        testID={`${id}-row`}
        label={t(sw.labelKey)}
        hint={t(pricingInclusionHintKey(sw, checked))}
        labelAccessory={
          <InfoTip
            testID={`${id}-info`}
            label={t(PRICING_INCLUSION_COPY.infoLabel)}
            text={t(sw.infoKey)}
          />
        }
        value={checked}
        onChange={includedField.onChange}
        disabled={disabled || follow}
      />
      {followKey ? (
        <FormCheckbox
          control={control}
          name={path('follow')}
          testID={`${id}-follow`}
          disabled={disabled}
          label={t(followKey, {
            vars: {
              value: t(
                inheritedValue ? PRICING_INCLUSION_COPY.included : PRICING_INCLUSION_COPY.onTop,
              ),
            },
          })}
        />
      ) : null}
    </YStack>
  );
}
