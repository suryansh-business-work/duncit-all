import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { venueFootfallHourlyBars } from '@duncit/utils';

import { SimpleBarChart } from '@/components/SimpleBarChart';
import { SurfaceCard } from '@/components/SurfaceCard';
import { useDateFormat } from '@/hooks/useDateFormat';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

import { LoadStates } from '../devices/LoadStates';
import type { VenueSmartLoad } from '../devices/useVenueSmartLoad';
import { Figure } from './Figure';
import type { Footfall } from './useInsights';

/** "Counts may be short between 3:10 and 3:25 — the camera was offline", once per gap. */
function GapWarnings({ gaps }: Readonly<{ gaps: Footfall['gaps'] }>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const { warning } = useThemeColors();
  return (
    <YStack
      testID="venue-smart-footfall-gaps"
      role="alert"
      gap={8}
      padding={12}
      borderRadius={16}
      backgroundColor="$soft"
    >
      {gaps.map((gap) => (
        <XStack key={`${gap.from}-${gap.to}`} gap={8} alignItems="center">
          <MaterialIcons name="warning-amber" size={18} color={warning} />
          <Text flex={1} fontSize={13} color="$color">
            {t('venueSmartCameras.insights.footfall.gap', {
              vars: { from: formatDateTime(gap.from), to: formatDateTime(gap.to) },
            })}
          </Text>
        </XStack>
      ))}
    </YStack>
  );
}

function FootfallFigures({ footfall }: Readonly<{ footfall: Footfall }>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const bars = venueFootfallHourlyBars(footfall.hourly);
  return (
    <YStack gap={12}>
      <XStack gap={8} flexWrap="wrap">
        <Figure
          plain
          centered
          testID="venue-smart-footfall-in"
          label={t('venueSmartCameras.insights.footfall.in')}
          value={footfall.total_in}
        />
        <Figure
          plain
          centered
          testID="venue-smart-footfall-out"
          label={t('venueSmartCameras.insights.footfall.out')}
          value={footfall.total_out}
        />
        <Figure
          plain
          centered
          testID="venue-smart-footfall-inside"
          label={t('venueSmartCameras.insights.footfall.insideNow')}
          value={footfall.inside_now}
        />
      </XStack>
      <Text testID="venue-smart-footfall-peak" fontSize={14} color="$color">
        {footfall.peak_hour
          ? t('venueSmartCameras.insights.footfall.peak', {
              vars: { time: formatDateTime(footfall.peak_hour.hour), count: footfall.peak_hour.in },
            })
          : t('venueSmartCameras.insights.footfall.noVisitors')}
      </Text>
      {bars.length > 0 ? (
        <YStack gap={8}>
          <Text fontSize={13} color="$muted">
            {t('venueSmartCameras.insights.footfall.byHour')}
          </Text>
          <SimpleBarChart
            testID="venue-smart-footfall-chart"
            data={bars.map((bar) => ({ label: String(bar.hour), value: bar.value }))}
          />
        </YStack>
      ) : null}
      {footfall.gaps.length > 0 ? <GapWarnings gaps={footfall.gaps} /> : null}
    </YStack>
  );
}

/** Visitors over the period: in, out, inside now, the busiest hour, an hourly chart and any camera gaps. */
export function FootfallCard({ state }: Readonly<{ state: VenueSmartLoad<Footfall> }>) {
  const { t } = useTranslation();
  return (
    <SurfaceCard testID="venue-smart-footfall" gap={12}>
      <Text role="heading" fontSize={16} fontWeight="700" color="$color">
        {t('venueSmartCameras.insights.footfall.title')}
      </Text>
      <LoadStates state={state} testID="venue-smart-footfall">
        {state.data ? <FootfallFigures footfall={state.data} /> : null}
      </LoadStates>
    </SurfaceCard>
  );
}
