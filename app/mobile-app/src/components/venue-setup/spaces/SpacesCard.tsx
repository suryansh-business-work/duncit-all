import { useMemo, useState, type ReactNode } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { radii, spacing } from '@duncit/auth-tokens';
import {
  BLANK_VENUE_SPACE,
  spacesTotal,
  takenSpaceNames,
  toVenueSpaceInput,
  venueSpacesOf,
  withoutSpace,
  withSpace,
  type VenueSpaceValues,
} from '@duncit/forms/schemas';

import { DuncitButton } from '@/components/DuncitButton';
import { ConfirmSheet } from '@/components/DuncitDialog';
import { PinnedActions } from '@/components/PinnedActions';
import { SectionHeader } from '@/components/SectionHeader';
import { SurfaceCard } from '@/components/SurfaceCard';
import { useSetupSave } from '@/components/venue-setup/useSetupSave';
import type { LoadedSetup } from '@/components/venue-setup/VenueSetupBody';
import type { VenueSpaceKind } from '@/generated/graphql/graphql';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { fireAndForget } from '@/utils/fire-and-forget';
import { SpaceRow } from './SpaceRow';
import { SpaceSheet } from './SpaceSheet';

type Open = { index: number | null; space: VenueSpaceValues };

/**
 * "Your spaces": every table, hall or area of the venue, each added and edited
 * in its own sheet and saved there and then. Web twin: VenueSpacesEditor in
 * `@duncit/availability-calendar`.
 */
export function SpacesCard({
  venue,
  config,
  save,
  barAction,
}: Readonly<LoadedSetup & { barAction?: ReactNode }>) {
  const { t } = useTranslation();
  const { color } = useThemeColors();
  const spaces = useMemo(() => venueSpacesOf(venue), [venue]);
  const [open, setOpen] = useState<Open | null>(null);
  const [removing, setRemoving] = useState<{ index: number; name: string } | null>(null);
  const status = useSetupSave();
  const editing = open?.index ?? null;
  const taken = useMemo(() => takenSpaceNames(spaces, editing), [spaces, editing]);
  const total = spacesTotal(spaces);
  const full = spaces.length >= config.capacity_item_limit;

  const show = (next: Open) => {
    status.clear();
    setOpen(next);
  };
  const askRemove = (index: number, name: string) => {
    status.clear();
    setRemoving({ index, name });
  };
  const write = (next: VenueSpaceValues[], done?: () => void) =>
    status.run(async () => {
      await save({ capacity_items: next.map((space) => toVenueSpaceInput<VenueSpaceKind>(space)) });
      done?.();
    });

  return (
    <YStack gap={spacing.md} testID="venue-spaces">
      <YStack gap={4}>
        <XStack alignItems="center" justifyContent="space-between" gap={spacing.sm}>
          <YStack flex={1}>
            <SectionHeader title={t('partners.venueSpaces.title')} />
          </YStack>
          {total > 0 ? (
            <Text
              testID="venue-spaces-total"
              paddingHorizontal={spacing.md}
              paddingVertical={spacing.xs}
              borderRadius={radii.pill}
              backgroundColor="$soft"
              fontSize={13}
              fontWeight="700"
              color="$accent"
            >
              {t('partners.venueSpaces.total', { vars: { total } })}
            </Text>
          ) : null}
        </XStack>
        <Text fontSize={13} color="$muted">
          {t('partners.venueSpaces.hint')}
        </Text>
      </YStack>
      {status.error && !open && !removing ? (
        <Text role="alert" testID="venue-spaces-error" fontSize={13} color="$danger">
          {status.error}
        </Text>
      ) : null}
      {spaces.length === 0 ? (
        <Text testID="venue-spaces-empty" fontSize={14} color="$muted">
          {t('partners.venueSpaces.empty')}
        </Text>
      ) : (
        // No gap between rows: their hairlines make them one list card.
        <SurfaceCard paddingVertical={spacing.xs} testID="venue-spaces-list">
          {spaces.map((space, index) => (
            <SpaceRow
              key={space.label}
              space={space}
              index={index}
              busy={status.saving}
              onEdit={() => show({ index, space })}
              onRemove={spaces.length > 1 ? () => askRemove(index, space.label) : undefined}
              onAi={(ai_enabled) =>
                fireAndForget(write(withSpace(spaces, index, { ...space, ai_enabled })))
              }
            />
          ))}
        </SurfaceCard>
      )}
      <PinnedActions>
        <XStack gap={spacing.sm}>
          <YStack flex={1}>
            <DuncitButton
              testID="space-add"
              label={t('partners.venueSpaces.add')}
              icon={<MaterialIcons name="add" size={20} color={color} />}
              variant="outline"
              size="lg"
              fullWidth
              disabled={full || status.saving}
              onPress={() => show({ index: null, space: BLANK_VENUE_SPACE })}
            />
          </YStack>
          {barAction ? <YStack flex={1}>{barAction}</YStack> : null}
        </XStack>
      </PinnedActions>
      {full ? (
        <Text role="status" testID="venue-spaces-limit" fontSize={12} color="$muted">
          {t('partners.venueSpaces.limit', { vars: { max: config.capacity_item_limit } })}
        </Text>
      ) : null}
      {open ? (
        <SpaceSheet
          title={
            open.index === null
              ? t('partners.venueSpaces.addTitle')
              : t('partners.venueSpaces.editTitle', { vars: { name: open.space.label } })
          }
          initialValues={open.space}
          limits={config}
          taken={taken}
          saving={status.saving}
          error={status.error}
          onSubmit={(space) => write(withSpace(spaces, open.index, space), () => setOpen(null))}
          onClose={() => setOpen(null)}
        />
      ) : null}
      {removing ? (
        <ConfirmSheet
          open
          busy={status.saving}
          testIDPrefix="space-remove"
          title={t('partners.venueSpaces.removeTitle', { vars: { name: removing.name } })}
          message={t('partners.venueSpaces.removeBody')}
          cancelLabel={t('partners.venueSpaces.cancel')}
          confirmLabel={t('partners.venueSpaces.removeConfirm')}
          busyLabel={t('partners.venueSpaces.removeConfirm')}
          error={status.error}
          onCancel={() => setRemoving(null)}
          onConfirm={() =>
            fireAndForget(write(withoutSpace(spaces, removing.index), () => setRemoving(null)))
          }
        />
      ) : null}
    </YStack>
  );
}
