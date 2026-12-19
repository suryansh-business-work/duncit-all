import { useMemo } from 'react';
import { useController, useForm } from 'react-hook-form';
import { Text, XStack, YStack } from 'tamagui';
import {
  NEARBY_TYPE_TAB_KEY,
  NEARBY_TYPES,
  nearbyInstagramText,
  type NearbyType,
} from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import { SelectChip } from '@/components/mobile/SelectChip';
import { TextField } from '@/components/TextField';
import type { NearbyCentres, NearbyMap } from '@/features/nearby/nearbyTypes';
import { useTranslation } from '@/hooks/useTranslation';
import { TabAlert } from '@/screens/lead/tabs/TabAlert';
import { formResolver } from '@/utils/form-resolver';
import { CentreChoice } from './CentreChoice';
import {
  findNearbyDefaults,
  makeNearbyMapSchema,
  NEARBY_RADIUS,
  type NearbyMapValues,
} from './find-nearby.types';

interface Props {
  map: NearbyMap;
  centres: NearbyCentres;
  /** Instagram is being read again. */
  reading: boolean;
  onSubmit: (values: NearbyMapValues) => Promise<unknown>;
  /** Reads the record's own Instagram again for addresses. */
  onReadAgain: () => void;
  /** Absent while there is no list to go back to. */
  onCancel?: () => void;
}

const toggled = (types: readonly NearbyType[], type: NearbyType) =>
  NEARBY_TYPES.filter((other) => (other === type ? !types.includes(type) : types.includes(other)));

/** Around which address, how far, and for whom. Nothing is typed in: the addresses are the ones on record. */
export function FindNearbyForm({
  map,
  centres,
  reading,
  onSubmit,
  onReadAgain,
  onCancel,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const { options, instagram } = centres;
  const resolver = useMemo(() => formResolver<NearbyMapValues>(makeNearbyMapSchema(t)), [t]);
  const { control, handleSubmit, formState } = useForm<NearbyMapValues>({
    defaultValues: findNearbyDefaults(map, options),
    resolver,
  });
  const { field: centre } = useController({ control, name: 'centre_key' });
  const { field: radius } = useController({ control, name: 'radius_km' });
  const { field: types, fieldState: typesState } = useController({ control, name: 'types' });
  const fromInstagram = options.some((option) => option.group === 'INSTAGRAM');
  const instagramNote = nearbyInstagramText(t, instagram, fromInstagram);

  return (
    <YStack gap="$3" testID="find-nearby-form">
      {options.length > 0 ? (
        <CentreChoice options={options} value={centre.value} onChange={centre.onChange} />
      ) : (
        <TabAlert tone="warning">{t('strategic.nearby.centre.none')}</TabAlert>
      )}
      {instagramNote ? (
        <Text color="$muted" fontSize="$2" testID="nearby-instagram-note">
          {instagramNote}
        </Text>
      ) : null}
      {instagram.handle ? (
        <XStack>
          <DuncitButton
            label={t('strategic.nearby.instagram.readAgain')}
            size="sm"
            variant="outline"
            loading={reading}
            onPress={onReadAgain}
            testID="nearby-instagram-again"
          />
        </XStack>
      ) : null}
      <TextField
        control={control}
        name="radius_km"
        label={t('strategic.nearby.radius')}
        keyboardType="decimal-pad"
        numeric={{}}
        testID="nearby-radius"
      />
      <XStack
        gap="$2"
        flexWrap="wrap"
        role="radiogroup"
        aria-label={t('strategic.nearby.radiusPresets')}
      >
        {NEARBY_RADIUS.marks.map((km) => (
          <SelectChip
            key={km}
            label={t('strategic.units.km', { vars: { km } })}
            selected={radius.value === km}
            onPress={() => radius.onChange(km)}
            testID={`nearby-radius-${km}`}
          />
        ))}
      </XStack>
      <YStack gap="$2" role="group" aria-label={t('strategic.nearby.look')}>
        <Text fontWeight="600">{t('strategic.nearby.look')}</Text>
        <XStack gap="$2" flexWrap="wrap">
          {NEARBY_TYPES.map((type) => (
            <SelectChip
              key={type}
              multiple
              label={t(NEARBY_TYPE_TAB_KEY[type])}
              selected={types.value.includes(type)}
              onPress={() => types.onChange(toggled(types.value, type))}
              testID={`nearby-type-${type}`}
            />
          ))}
        </XStack>
        {typesState.error ? (
          <Text color="$danger" fontSize="$2" role="alert">
            {typesState.error.message}
          </Text>
        ) : null}
      </YStack>
      <DuncitButton
        label={t('strategic.nearby.find')}
        fullWidth
        loading={formState.isSubmitting}
        disabled={options.length === 0}
        onPress={handleSubmit((values) => onSubmit(values))}
        testID="find-nearby"
      />
      {onCancel ? (
        <DuncitButton
          label={t('strategic.cancel')}
          variant="ghost"
          fullWidth
          onPress={onCancel}
          testID="find-nearby-cancel"
        />
      ) : null}
    </YStack>
  );
}
