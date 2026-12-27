import { Text } from 'tamagui';
import type { VenueFeatureRow } from '@duncit/utils';

import { ToggleRow } from '@/components/ToggleRow';
import { useTranslation } from '@/hooks/useTranslation';

interface FeatureSwitchProps {
  row: VenueFeatureRow;
  disabled: boolean;
  onChange: (shown: boolean) => void;
}

/** One page of the menu: its name, what it is for, the plan it comes with, and its switch. */
export function FeatureSwitch({ row, disabled, onChange }: Readonly<FeatureSwitchProps>) {
  const { t } = useTranslation();
  const { item, always, shown, plan } = row;
  const planNote = plan
    ? t('studioMenu.features.plan', { vars: { plan: t(`venuePlans.plans.${plan}.name`) } })
    : null;
  const note = always ? t('studioMenu.features.always') : planNote;
  return (
    <ToggleRow
      testID={`venue-feature-${item.key}`}
      label={t(item.labelKey)}
      hint={t(item.hintKey)}
      value={shown}
      disabled={always || disabled}
      onChange={onChange}
      labelAction={
        note ? (
          <Text fontSize={12} color="$muted">
            {note}
          </Text>
        ) : undefined
      }
    />
  );
}
