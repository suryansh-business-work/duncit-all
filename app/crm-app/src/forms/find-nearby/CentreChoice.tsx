import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack, useTheme } from 'tamagui';
import {
  NEARBY_CENTRE_GROUP_KEY,
  nearbyCentreGroups,
  nearbyCentreSourceText,
  nearbyCentreText,
  strategicWebUrl,
} from '@duncit/utils';

import { MOBILE } from '@/constants/design';
import type { NearbyCentre } from '@/features/nearby/nearbyTypes';
import { useTranslation } from '@/hooks/useTranslation';
import { LinkText } from '@/screens/lead/tabs/parts/LinkText';
import { haptics } from '@/services/haptics';

interface RowProps {
  option: NearbyCentre;
  selected: boolean;
  onPick: () => void;
}

/** One address: what it is called, where it comes from and how exact it is. The whole row is the target. */
function CentreRow({ option, selected, onPick }: Readonly<RowProps>) {
  const { t } = useTranslation();
  const theme = useTheme();
  const address = nearbyCentreText(t, option);
  const lines = [
    nearbyCentreSourceText(t, option),
    option.label ? address : '',
    option.precision === 'AREA' ? t('strategic.nearby.centre.approximate') : '',
  ].filter(Boolean);
  const name = option.label || address;
  const post = strategicWebUrl(option.source_url);
  return (
    <YStack>
      <XStack
        accessible
        role="radio"
        aria-checked={selected}
        aria-label={[name, ...lines].join(', ')}
        onPress={() => {
          haptics.tap();
          onPick();
        }}
        minHeight={MOBILE.touch}
        paddingVertical="$1"
        alignItems="center"
        gap="$3"
        pressStyle={{ backgroundColor: '$soft' }}
        testID={`nearby-centre-${option.key}`}
      >
        <MaterialIcons
          name={selected ? 'radio-button-checked' : 'radio-button-unchecked'}
          size={MOBILE.icon}
          color={selected ? theme.primary?.val : theme.muted?.val}
        />
        <YStack flex={1}>
          <Text fontWeight="600">{name}</Text>
          {lines.map((line) => (
            <Text key={line} color="$muted" fontSize="$2">
              {line}
            </Text>
          ))}
        </YStack>
      </XStack>
      {post ? <LinkText href={post} label={t('strategic.nearby.centre.openPost')} /> : null}
    </YStack>
  );
}

interface Props {
  options: readonly NearbyCentre[];
  value: string;
  onChange: (key: string) => void;
}

/** Every address on record, under where it comes from. One choice in all: they are one radio group. */
export function CentreChoice({ options, value, onChange }: Readonly<Props>) {
  const { t } = useTranslation();
  const label = t('strategic.nearby.centre.pick');
  return (
    <YStack gap="$2" role="radiogroup" aria-label={label}>
      <Text fontWeight="600">{label}</Text>
      {nearbyCentreGroups(options).map(({ group, options: listed }) => (
        <YStack key={group} testID={`nearby-centres-${group}`}>
          <Text color="$muted" fontSize="$2" fontWeight="700">
            {t(NEARBY_CENTRE_GROUP_KEY[group])}
          </Text>
          {listed.map((option) => (
            <CentreRow
              key={option.key}
              option={option}
              selected={option.key === value}
              onPick={() => onChange(option.key)}
            />
          ))}
        </YStack>
      ))}
    </YStack>
  );
}
