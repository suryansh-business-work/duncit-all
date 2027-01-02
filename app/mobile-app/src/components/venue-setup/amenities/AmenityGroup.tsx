import { useMemo } from 'react';
import { useController, type Control } from 'react-hook-form';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';
import {
  addOwnEntry,
  optionKey,
  ownOptionListView,
  toggleOption,
  type OwnOptionLimits,
} from '@duncit/forms/schemas';

import { SelectChip } from '@/components/venue-availability/SelectChip';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { OwnEntry } from './OwnEntry';
import { hitSlopFor } from '@/utils/hit-slop';

export interface AmenityValues {
  amenities: string[];
  facilities: string[];
  security: string[];
}

export interface AmenityGroupDef {
  name: 'amenities' | 'facilities' | 'security';
  label: string;
  hint: string;
  /** The catalogue's options — the server's, never typed into the app. */
  options: readonly string[];
}

interface Props {
  control: Control<AmenityValues>;
  group: AmenityGroupDef;
  search: string;
  limits: OwnOptionLimits;
}

/**
 * One list (Amenities, Facilities or Venue Security): the catalogue's options,
 * then the venue's own entries (removable), then "+" in the same row — all narrowed by the
 * page's one search. The Tamagui twin of the Partner app's AmenityGroup.
 */
export function AmenityGroup({ control, group, search, limits }: Readonly<Props>) {
  const { field } = useController({ control, name: group.name });
  const { value, onChange } = field;
  const { t } = useTranslation();
  const { onPrimary } = useThemeColors();
  const { taken, options, ownShown, term, nothingMatches, canAdd } = useMemo(
    () => ownOptionListView(value, group.options, search, limits.limit),
    [value, group.options, search, limits.limit],
  );

  return (
    <YStack gap={8} testID={`amenity-group-${group.name}`}>
      <Text role="heading" fontSize={18} fontWeight="700" color="$color">
        {group.label}
      </Text>
      <Text fontSize={12} color="$muted">
        {group.hint}
      </Text>
      <XStack gap={8} flexWrap="wrap" role="group" aria-label={group.label}>
        {options.map((option) => (
          <SelectChip
            key={option}
            testID={`amenity-${group.name}-${option}`}
            role="checkbox"
            label={option}
            selected={taken.has(optionKey(option))}
            onPress={() => onChange(toggleOption(value, option))}
          />
        ))}
        {ownShown.map((entry) => (
          <XStack
            hitSlop={hitSlopFor(36)}
            key={entry}
            testID={`amenity-${group.name}-own-${entry}`}
            role="button"
            aria-label={t('partners.registerVenuePage.removeOwnEntry', { vars: { entry } })}
            tabIndex={0}
            onPress={() => onChange(value.filter((item) => item !== entry))}
            pressStyle={PRESS_STYLE.inline}
            alignItems="center"
            gap={4}
            minHeight={36}
            paddingHorizontal={12}
            borderRadius={999}
            backgroundColor="$primary"
          >
            <Text fontSize={13} fontWeight="600" color="$onPrimary">
              {entry}
            </Text>
            <MaterialIcons name="close" size={16} color={onPrimary} />
          </XStack>
        ))}
        {canAdd ? (
          <OwnEntry
            groupLabel={group.label}
            maxLength={limits.maxLength}
            taken={taken}
            initial={term}
            onAdd={(entry) => onChange(addOwnEntry(value, group.options, entry))}
            testID={`amenity-${group.name}-add`}
          />
        ) : null}
      </XStack>
      {canAdd ? null : (
        <Text testID={`amenity-${group.name}-limit`} fontSize={12} color="$muted">
          {t('partners.registerVenuePage.ownEntryLimitReached', { vars: { limit: limits.limit } })}
        </Text>
      )}
      {nothingMatches ? (
        <Text role="status" testID={`amenity-${group.name}-no-match`} fontSize={12} color="$muted">
          {t('partners.registerVenuePage.amenitySearchNoMatch', { vars: { term } })}
        </Text>
      ) : null}
    </YStack>
  );
}
