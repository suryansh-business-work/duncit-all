import type { ReactNode } from 'react';
import { Controller, useWatch, type Control } from 'react-hook-form';
import { YStack } from 'tamagui';
import type { RegisterVenueValues, TaxToggle } from '@duncit/forms/schemas';

import { FormTextField } from '@/components/FormTextField';
import { ToggleRow } from '@/components/ToggleRow';
import { useTranslation } from '@/hooks/useTranslation';

/** Each switch's number and words (`partners.registerVenuePage.*`). */
const TAX_IDS = {
  has_gstin: { name: 'gstin', label: 'GSTIN', toggle: 'hasGstin' },
  has_pan: { name: 'pan', label: 'PAN', toggle: 'hasPan' },
} as const;

interface Props {
  control: Control<RegisterVenueValues>;
  toggle: TaxToggle;
  locked: boolean;
  /** The switch was turned off: its proof document goes with it. */
  onOff: () => void;
  /** The proof document, shown with the number while the switch is on. */
  children: ReactNode;
}

/** An optional tax id: a switch, and its number and proof only while it is on. Web twin: TaxIdField. */
export function TaxIdField({ control, toggle, locked, onOff, children }: Readonly<Props>) {
  const { t } = useTranslation();
  const { name, label, toggle: words } = TAX_IDS[toggle];
  const has = useWatch({ control, name: toggle });
  return (
    <YStack gap={12}>
      <Controller
        control={control}
        name={toggle}
        render={({ field }) => (
          <ToggleRow
            testID={`venue-${toggle}`}
            label={t(`partners.registerVenuePage.${words}`)}
            hint={t(`partners.registerVenuePage.${words}Hint`)}
            value={field.value}
            disabled={locked}
            onChange={(next) => {
              field.onChange(next);
              if (!next) onOff();
            }}
          />
        )}
      />
      {has ? (
        <>
          <FormTextField
            control={control}
            name={name}
            label={label}
            hint={t(
              locked
                ? 'partners.registerVenuePage.lockedAfterApproval'
                : `partners.registerVenuePage.hints.${name}`,
            )}
            autoCapitalize="characters"
            editable={!locked}
            required
          />
          {children}
        </>
      ) : null}
    </YStack>
  );
}
