import { MaterialIcons } from '@expo/vector-icons';
import { Input, Text, XStack, YStack } from 'tamagui';

import type { ContactsScope } from '@/hooks/useContacts';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { spacing } from '@duncit/auth-tokens';
import { PRESS_STYLE } from '@duncit/buttons-native';
import { hitSlopFor } from '@/utils/hit-slop';

const SCOPES: ContactsScope[] = ['all', 'nearby', 'invite'];

interface Props {
  scope: ContactsScope;
  onScope: (scope: ContactsScope) => void;
  search: string;
  onSearch: (value: string) => void;
}

/** The three lists this screen holds: everyone matched, only the matches in
 * the viewer's city, and the contacts who are not here yet — plus the search
 * the three share. Twin of mWeb's `ContactsToolbar` (rule 27). */
export function ContactsFilters({ scope, onScope, search, onSearch }: Readonly<Props>) {
  const { t } = useTranslation();
  const { muted } = useThemeColors();
  const labels: Record<ContactsScope, string> = {
    all: t('mweb.contacts.filterAll'),
    nearby: t('mweb.contacts.filterNearby'),
    invite: t('mweb.contacts.filterInvite'),
  };
  return (
    <YStack gap={10} paddingHorizontal={spacing.screen}>
      <XStack testID="contacts-scope-tabs" role="tablist" gap={8}>
        {SCOPES.map((value) => {
          const selected = scope === value;
          return (
            <XStack
              hitSlop={hitSlopFor(40)}
              key={value}
              testID={`contacts-scope-${value}`}
              role="tab"
              aria-selected={selected}
              tabIndex={0}
              onPress={() => onScope(value)}
              flex={1}
              height={40}
              alignItems="center"
              justifyContent="center"
              borderRadius={999}
              backgroundColor={selected ? '$primary' : '$surface'}
              pressStyle={PRESS_STYLE.control}
            >
              <Text fontSize={13} fontWeight="600" color={selected ? '$onPrimary' : '$color'}>
                {labels[value]}
              </Text>
            </XStack>
          );
        })}
      </XStack>
      <XStack
        alignItems="center"
        gap={8}
        paddingHorizontal={16}
        height={48}
        borderRadius={999}
        backgroundColor="$surface"
      >
        <MaterialIcons name="search" size={20} color={muted} />
        <Input
          testID="contacts-search"
          aria-label={t('mweb.contacts.searchPlaceholder')}
          flex={1}
          unstyled
          value={search}
          onChangeText={onSearch}
          placeholder={t('mweb.contacts.searchPlaceholder')}
          placeholderTextColor="$muted"
          color="$color"
          fontSize={15}
          returnKeyType="search"
        />
      </XStack>
    </YStack>
  );
}
