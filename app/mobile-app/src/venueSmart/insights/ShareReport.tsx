import { Share } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { venueReportLines, venueReportText, type VenueReportParts } from '@duncit/utils';

import type { DashboardWindow } from '@/components/dashboard-period/dashboardPeriod';
import { DuncitButton } from '@/components/DuncitButton';
import { PinnedActions } from '@/components/PinnedActions';
import { useDateFormat } from '@/hooks/useDateFormat';
import { usePublicFinance } from '@/hooks/usePublicFinance';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

import { ActionError } from '../devices/LoadStates';
import { useVenueSmartAction } from '../devices/useVenueSmartAction';
import { money } from '../pos/money';

interface Props {
  parts: VenueReportParts;
  days: DashboardWindow['days'];
}

/** Share report: the shown figures as a message, through the phone's own share sheet. */
export function ShareReport({ parts, days }: Readonly<Props>) {
  const { t } = useTranslation();
  const { formatDay } = useDateFormat();
  const { currency } = usePublicFinance();
  const { onPrimary } = useThemeColors();
  const action = useVenueSmartAction(
    'shareReport',
    t('venueSmartCameras.insights.report.shareFailed'),
  );
  const title = t(
    `venueSmartCameras.insights.report.${days.from === days.to ? 'title' : 'titleRange'}`,
    { vars: { from: formatDay(days.from), to: formatDay(days.to) } },
  );
  const share = () =>
    action.run(() => {
      const lines = venueReportLines(t, parts, (paise) => money(paise, currency));
      return Share.share({ message: venueReportText(title, lines) });
    });
  return (
    <PinnedActions>
      <ActionError message={action.error} testID="venue-smart-report-share-error" />
      <DuncitButton
        testID="venue-smart-report-share"
        label={t('venueSmartCameras.insights.report.share')}
        size="lg"
        fullWidth
        loading={action.busy}
        icon={<MaterialIcons name="share" size={20} color={onPrimary} />}
        onPress={() => void share()}
      />
    </PinnedActions>
  );
}
