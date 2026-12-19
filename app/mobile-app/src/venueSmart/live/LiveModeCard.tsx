import { useCallback, useState } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';
import { VENUE_LIVE_MODE_COPY } from '@duncit/utils';

import { SurfaceCard } from '@/components/SurfaceCard';
import { VenueLiveMode } from '@/generated/graphql/graphql';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { graphqlRequest } from '@/services/graphql.client';

import { ChoiceRows } from '../devices/ChoiceRows';
import { ActionError } from '../devices/LoadStates';
import { useVenueSmartAction } from '../devices/useVenueSmartAction';
import { useVenueSmartLoad } from '../devices/useVenueSmartLoad';
import { SetVenueSmartLiveModeDocument, VenueSmartLiveSettingsDocument } from './queries';

const MODE_ICON = {
  [VenueLiveMode.Auto]: 'wifi',
  [VenueLiveMode.LocalOnly]: 'wifi-lock',
  [VenueLiveMode.Off]: 'visibility-off',
} as const;

/**
 * Who carries the live picture, closed to one line until it is tapped. The
 * same switch is in the Venues portal. `onChanged` starts the live view again.
 */
export function LiveModeCard({
  venueId,
  onChanged,
}: Readonly<{ venueId: string; onChanged: () => void }>) {
  const { t } = useTranslation();
  const { accent, muted } = useThemeColors();
  const [open, setOpen] = useState(false);
  const fetcher = useCallback(
    async () =>
      (await graphqlRequest(VenueSmartLiveSettingsDocument, { venue_id: venueId }, { auth: true }))
        .venueLiveSettings.mode,
    [venueId],
  );
  const mode = useVenueSmartLoad<VenueLiveMode>(fetcher, 'liveMode');
  const action = useVenueSmartAction('setLiveMode', t('venueSmartCameras.common.saveFailed'));
  // Off with the plan or the flag, or not loaded: the live view itself says what is wrong.
  if (!mode.data) return null;
  const now = t(VENUE_LIVE_MODE_COPY[mode.data].labelKey);

  const choose = async (next: VenueLiveMode) => {
    const saved = await action.run(() =>
      graphqlRequest(
        SetVenueSmartLiveModeDocument,
        { venue_id: venueId, mode: next },
        { auth: true },
      ),
    );
    if (!saved) return;
    mode.setData(saved.setVenueLiveMode.mode);
    setOpen(false);
    onChanged();
  };

  return (
    <SurfaceCard gap={12}>
      <XStack
        testID="venue-smart-live-mode-toggle"
        role="button"
        aria-label={`${t('venueSmartCameras.live.mode.title')}. ${now}`}
        aria-expanded={open}
        tabIndex={0}
        onPress={() => setOpen(!open)}
        pressStyle={PRESS_STYLE.row}
        alignItems="center"
        gap={14}
        minHeight={48}
      >
        <MaterialIcons name={MODE_ICON[mode.data]} size={24} color={accent} />
        <YStack flex={1} gap={2}>
          <Text fontSize={16} fontWeight="600" color="$color">
            {t('venueSmartCameras.live.mode.title')}
          </Text>
          <Text testID="venue-smart-live-mode-now" fontSize={13} color="$muted">
            {now}
          </Text>
        </YStack>
        <MaterialIcons name={open ? 'expand-less' : 'expand-more'} size={22} color={muted} />
      </XStack>
      {open ? (
        <ChoiceRows
          testID="venue-smart-live-mode"
          label={t('venueSmartCameras.live.mode.question')}
          options={Object.values(VenueLiveMode).map((value) => ({
            value,
            label: t(VENUE_LIVE_MODE_COPY[value].labelKey),
            hint: t(VENUE_LIVE_MODE_COPY[value].hintKey),
            icon: MODE_ICON[value],
          }))}
          value={mode.data}
          onChange={(next) => void choose(next)}
        />
      ) : null}
      <ActionError message={action.error} testID="venue-smart-live-mode-error" />
    </SurfaceCard>
  );
}
