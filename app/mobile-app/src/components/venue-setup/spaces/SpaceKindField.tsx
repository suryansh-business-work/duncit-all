import { useState } from 'react';
import { useController, type Control } from 'react-hook-form';
import { YStack } from 'tamagui';
import type { VenueSpaceValues } from '@duncit/forms/schemas';

import { FieldLabel } from '@/components/Field';
import { SelectOptionRow } from '@/forms/components/SelectOptionRow';
import { SelectTrigger } from '@/forms/components/SelectTrigger';
import { FieldError } from '@/forms/venue-pricing/ControlledTimeField';
import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  control: Control<VenueSpaceValues>;
  /** `venueRegistrationConfig.space_kinds`, in the server's order. */
  kinds: readonly string[];
}

/** "What is this capacity for?": a dropdown that opens in place, so the sheet it sits in stays put. */
export function SpaceKindField({ control, kinds }: Readonly<Props>) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const { field, fieldState } = useController({ control, name: 'kind' });
  const label = t('partners.venueSpaces.kind');
  const nameOf = (kind: string) => t(`partners.venueSpaces.kinds.${kind}`);
  const pick = (kind: string) => {
    field.onChange(kind);
    setOpen(false);
  };

  return (
    <YStack gap={8}>
      <FieldLabel label={label} required testID="space-kind" />
      <SelectTrigger
        testID="space-kind"
        label={label}
        text={field.value ? nameOf(field.value) : ''}
        placeholder={t('partners.venueSpaces.kindPlaceholder')}
        hasError={Boolean(fieldState.error)}
        expanded={open}
        onOpen={() => setOpen((shown) => !shown)}
      />
      <FieldError message={fieldState.error?.message} testID="space-kind-error" />
      {open ? (
        <YStack
          testID="space-kind-options"
          role="radiogroup"
          aria-label={label}
          paddingHorizontal={12}
          borderRadius={14}
          borderWidth={1}
          borderColor="$borderColor"
          backgroundColor="$surface"
        >
          {kinds.map((kind) => (
            <SelectOptionRow
              key={kind}
              testID={`space-kind-${kind}`}
              option={{ value: kind, label: nameOf(kind) }}
              active={field.value === kind}
              onPress={() => pick(kind)}
            />
          ))}
        </YStack>
      ) : null}
    </YStack>
  );
}
