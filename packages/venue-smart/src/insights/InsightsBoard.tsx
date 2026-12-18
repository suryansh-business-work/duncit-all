import { useMemo, useState } from 'react';
import { Alert, AlertTitle, Stack } from '@mui/material';
import { useDateFormat } from '@duncit/app-settings';
import { isVenueInsightRangeTooLong, startOfDayInZone, VENUE_SMART_FLAGS } from '@duncit/utils';
import { useFloorCopy } from '../common/copy';
import type { SmartFlags } from '../common/flags';
import FloorCard from './FloorCard';
import FootfallCard from './FootfallCard';
import type { PeriodDateField } from './forms/custom-period';
import { DEFAULT_INSIGHT_PERIOD, insightWindow } from './insightWindow';
import PeriodPicker from './PeriodPicker';

interface Props {
  venueId: string;
  isOn: SmartFlags['isOn'];
  DateField: PeriodDateField;
}

const NOON_MS = 12 * 3_600_000;

/**
 * The picked venue's report over the period the owner picks: visitors (while
 * footfall counting is on), then tables (while Tables or Table monitoring is
 * on). A period longer than the server reads is refused before anything is asked.
 */
export default function InsightsBoard({ venueId, isOn, DateField }: Readonly<Props>) {
  const { t } = useFloorCopy();
  const fmt = useDateFormat({ timeZoneAware: true });
  const [choice, setChoice] = useState(DEFAULT_INSIGHT_PERIOD);
  const today = fmt.dayKey(fmt.now());
  // Read at noon of today in the business zone, so the window only moves when the day does.
  const window = useMemo(() => insightWindow(choice, new Date(startOfDayInZone(today, fmt.timeZone) + NOON_MS), fmt.timeZone), [choice, fmt.timeZone, today]);
  const tooLong = isVenueInsightRangeTooLong(window);
  const showFootfall = isOn(VENUE_SMART_FLAGS.FOOTFALL);
  const showFloor = isOn(VENUE_SMART_FLAGS.TABLES) || isOn(VENUE_SMART_FLAGS.TABLE_MONITORING);
  return (
    <Stack spacing={2}>
      <PeriodPicker choice={choice} window={window} DateField={DateField} onChange={setChoice} />
      {tooLong ? (
        <Alert severity="warning" role="alert" data-testid="insights-too-long">
          {t('venueSmartCameras.insights.tooLong')}
        </Alert>
      ) : null}
      {showFootfall && !tooLong ? <FootfallCard venueId={venueId} window={window} timeZone={fmt.timeZone} /> : null}
      {showFloor && !tooLong ? <FloorCard venueId={venueId} window={window} /> : null}
      {showFootfall || showFloor ? null : (
        <Alert severity="info" data-testid="insights-empty">
          <AlertTitle>{t('venueSmartCameras.insights.emptyTitle')}</AlertTitle>
          {t('venueSmartCameras.insights.emptyHint')}
        </Alert>
      )}
    </Stack>
  );
}
