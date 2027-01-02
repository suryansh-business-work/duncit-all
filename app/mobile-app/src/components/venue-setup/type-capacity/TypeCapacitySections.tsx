import { YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';

import { DuncitButton } from '@/components/DuncitButton';
import { SpacesCard } from '@/components/venue-setup/spaces/SpacesCard';
import type { LoadedSetup } from '@/components/venue-setup/VenueSetupBody';
import { useTranslation } from '@/hooks/useTranslation';
import { useVenueTypeForm } from './useVenueTypeForm';
import { VenueTypeCard } from './VenueTypeCard';

/** The type card and the spaces, with the type's Save beside "Add space". */
export function TypeCapacitySections(setup: Readonly<LoadedSetup>) {
  const { t } = useTranslation();
  const typeForm = useVenueTypeForm(setup);
  const { form, status, locked, onSave } = typeForm;

  return (
    <YStack gap={spacing.sectionGap}>
      <VenueTypeCard config={setup.config} typeForm={typeForm} />
      <SpacesCard
        {...setup}
        barAction={
          locked ? null : (
            <DuncitButton
              testID="venue-type-save"
              label={t('partners.venueSetup.save')}
              size="lg"
              fullWidth
              onPress={onSave}
              disabled={status.saving || !form.formState.isDirty}
              loading={status.saving}
            />
          )
        }
      />
    </YStack>
  );
}
