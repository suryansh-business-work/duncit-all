import { useState, type ComponentProps } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { SectionHeader } from '@/components/SectionHeader';
import { SurfaceCard } from '@/components/SurfaceCard';
import type { PublicVenueDetails } from '@/hooks/useHostsVenues';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

import { VenueChip } from './VenueChip';

/** How many items show before "Show all". */
const PREVIEW = 4;

type Group = Readonly<{
  key: string;
  title: string;
  items: string[];
  icon: ComponentProps<typeof MaterialIcons>['name'];
}>;

/** Amenities / Facilities / Security: a surface card of soft pills. */
function ChipsGroup({ group }: Readonly<{ group: Group }>) {
  if (group.items.length === 0) return null;
  return (
    <SurfaceCard gap={12}>
      <SectionHeader title={group.title} />
      <XStack flexWrap="wrap" gap={8}>
        {group.items.map((item) => (
          <VenueChip key={item} label={item} />
        ))}
      </XStack>
    </SurfaceCard>
  );
}

/** Amenities, facilities and security as one short grid; "Show all" opens the
 * three full groups. mWeb twin: VenueDetailsPage/VenueOffers. */
export function VenueOffers({ venue }: Readonly<{ venue: PublicVenueDetails }>) {
  const { t } = useTranslation();
  const { accent } = useThemeColors();
  const [all, setAll] = useState(false);
  const groups: Group[] = [
    {
      key: 'amenities',
      title: t('mweb.common.amenities'),
      items: venue.amenities ?? [],
      icon: 'check-circle-outline',
    },
    {
      key: 'facilities',
      title: t('mweb.common.facilities'),
      items: venue.facilities ?? [],
      icon: 'build',
    },
    {
      key: 'security',
      title: t('mweb.common.venueSecurity'),
      items: venue.security ?? [],
      icon: 'shield',
    },
  ];
  const items = groups.flatMap((group) =>
    group.items.map((item) => ({ item, key: `${group.key}-${item}`, icon: group.icon })),
  );
  if (items.length === 0) return null;

  return (
    <YStack testID="venue-offers" gap={12}>
      <SectionHeader testID="venue-offers-header" title={t('mweb.venueDetailsPage.offers')} />
      {all ? (
        groups.map((group) => <ChipsGroup key={group.key} group={group} />)
      ) : (
        <XStack flexWrap="wrap" rowGap={16}>
          {items.slice(0, PREVIEW).map(({ item, key, icon }) => (
            <XStack key={key} width="50%" alignItems="center" gap={12} paddingRight={8}>
              <YStack
                width={44}
                height={44}
                borderRadius={16}
                backgroundColor="$soft"
                alignItems="center"
                justifyContent="center"
              >
                <MaterialIcons name={icon} size={20} color={accent} aria-hidden />
              </YStack>
              <Text flex={1} fontSize={14} fontWeight="600" color="$color">
                {item}
              </Text>
            </XStack>
          ))}
        </XStack>
      )}
      {items.length > PREVIEW ? (
        <XStack
          testID="venue-offers-toggle"
          role="button"
          tabIndex={0}
          aria-expanded={all}
          onPress={() => setAll((open) => !open)}
          alignSelf="flex-start"
          minHeight={44}
          alignItems="center"
          pressStyle={PRESS_STYLE.row}
        >
          <Text fontSize={14} fontWeight="700" color="$accent">
            {all
              ? t('mweb.venueDetailsPage.showLess')
              : t('mweb.venueDetailsPage.showAll', { vars: { count: String(items.length) } })}
          </Text>
        </XStack>
      ) : null}
    </YStack>
  );
}
