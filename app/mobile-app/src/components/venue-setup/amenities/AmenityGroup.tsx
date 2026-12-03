import { useMemo } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';
import {
  matchesSearch,
  optionKey,
  ownEntriesOf,
  type OwnOptionLimits,
} from '@duncit/forms/schemas';

import { SelectChip } from '@/components/venue-availability/SelectChip';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { OwnEntry } from './OwnEntry';

export interface AmenityGroupDef {
  name: 'amenities' | 'facilities' | 'security';
  label: string;
  hint: string;
  /** The catalogue's options — the server's, never typed into the app. */
  options: readonly string[];
}

interface Props {
  group: AmenityGroupDef;
  value: string[];
  onChange: (next: string[]) => void;
  search: string;
  limits: OwnOptionLimits;
}

/**
 * One list (Amenities, Facilities or Venue Security): the catalogue's options,
 * then the venue's own entries (removable), then "+" — all narrowed by the
 * page's one search. The Tamagui twin of the Partner app's AmenityGroup.
 */
export function AmenityGroup({ group, value, onChange, search, limits }: Readonly<Props>) {
  const { t } = useTranslation();
  const { onPrimary } = useThemeColors();
  const own = ownEntriesOf(value, group.options);
  const taken = useMemo(() => new Set(value.map(optionKey)), [value]);
  const options = group.options.filter((option) => matchesSearch(option, search));
  const ownShown = own.filter((entry) => matchesSearch(entry, search));
  const toggle = (option: string) =>
    onChange(
      taken.has(optionKey(option))
        ? value.filter((item) => optionKey(item) !== optionKey(option))
        : [...value, option],
    );
  // A typed name the catalogue already offers picks that option, in the catalogue's spelling.
  const add = (entry: string) =>
    onChange([
      ...value,
      group.options.find((option) => optionKey(option) === optionKey(entry)) ?? entry,
    ]);
  const canAdd = own.length < limits.limit;
  const term = search.trim();
  const nothingMatches = term !== '' && options.length === 0 && ownShown.length === 0;

  return (
    <YStack gap={8} testID={`amenity-group-${group.name}`}>
      <Text fontSize={14} fontWeight="700" color="$color">
        {group.label}
      </Text>
      <Text fontSize={12} color="$muted">
        {group.hint}
      </Text>
      <XStack gap={6} flexWrap="wrap" role="group" aria-label={group.label}>
        {options.map((option) => (
          <SelectChip
            key={option}
            testID={`amenity-${group.name}-${option}`}
            role="checkbox"
            label={option}
            selected={taken.has(optionKey(option))}
            onPress={() => toggle(option)}
          />
        ))}
        {ownShown.map((entry) => (
          <XStack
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
            paddingHorizontal={14}
            borderRadius={999}
            backgroundColor="$primary"
          >
            <Text fontSize={13} fontWeight="600" color="$onPrimary">
              {entry}
            </Text>
            <MaterialIcons name="close" size={16} color={onPrimary} />
          </XStack>
        ))}
      </XStack>
      {canAdd ? (
        <OwnEntry
          groupLabel={group.label}
          maxLength={limits.maxLength}
          taken={taken}
          initial={term}
          onAdd={add}
          testID={`amenity-${group.name}-add`}
        />
      ) : (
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
