import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';
import { PRESS_STYLE } from '@duncit/buttons-native';
import { SPACE_TABLE, spaceSummary, type VenueSpaceValues } from '@duncit/forms/schemas';

import { ToggleRow } from '@/components/ToggleRow';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { SpaceThumb } from './SpaceThumb';

interface IconProps {
  testID: string;
  icon: 'edit' | 'delete-outline';
  label: string;
  disabled: boolean;
  onPress: () => void;
}

function RowIcon({ testID, icon, label, disabled, onPress }: Readonly<IconProps>) {
  const { muted, danger } = useThemeColors();
  return (
    <XStack
      testID={testID}
      role="button"
      tabIndex={0}
      aria-label={label}
      aria-disabled={disabled}
      width={44}
      height={44}
      alignItems="center"
      justifyContent="center"
      opacity={disabled ? 0.5 : 1}
      pressStyle={PRESS_STYLE.inline}
      onPress={disabled ? undefined : onPress}
    >
      <MaterialIcons name={icon} size={22} color={icon === 'delete-outline' ? danger : muted} />
    </XStack>
  );
}

interface Props {
  space: VenueSpaceValues;
  index: number;
  busy: boolean;
  onEdit: () => void;
  /** Left out for a venue's only space: it must keep one. */
  onRemove?: () => void;
  onAi: (next: boolean) => void;
}

/** One space: its photo, name, what it is and how many people — and for a table, the AI switch. */
export function SpaceRow({ space, index, busy, onEdit, onRemove, onAi }: Readonly<Props>) {
  const { t } = useTranslation();
  const table = space.kind === SPACE_TABLE;
  const vars = { name: space.label };
  return (
    <YStack
      testID={`space-${index}`}
      paddingVertical={spacing.md}
      gap={spacing.xs}
      // A hairline between rows of the one list, none above the first.
      borderTopWidth={index > 0 ? 1 : 0}
      borderColor="$borderColor"
    >
      <XStack gap={12} alignItems="center">
        <SpaceThumb
          url={space.photo_url}
          table={table}
          size={48}
          label={t('partners.venueSpaces.photoOf', { vars })}
        />
        <YStack flex={1} gap={2}>
          <Text fontSize={15} fontWeight="700" color="$color">
            {space.label}
          </Text>
          <Text fontSize={13} color="$muted">
            {spaceSummary(t, space)}
          </Text>
          {space.kind ? null : (
            <Text fontSize={12} color="$warning" testID={`space-${index}-kind-missing`}>
              {t('partners.venueSpaces.kindMissing')}
            </Text>
          )}
        </YStack>
        <RowIcon
          testID={`space-${index}-edit`}
          icon="edit"
          label={t('partners.venueSpaces.edit', { vars })}
          disabled={busy}
          onPress={onEdit}
        />
        {onRemove ? (
          <RowIcon
            testID={`space-${index}-remove`}
            icon="delete-outline"
            label={t('partners.venueSpaces.remove', { vars })}
            disabled={busy}
            onPress={onRemove}
          />
        ) : null}
      </XStack>
      {table ? (
        <ToggleRow
          testID={`space-${index}-ai`}
          label={t('partners.venueSpaces.aiTitle')}
          switchLabel={t('partners.venueSpaces.aiFor', { vars })}
          value={space.ai_enabled}
          disabled={busy}
          onChange={onAi}
        />
      ) : null}
    </YStack>
  );
}
