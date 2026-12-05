import { SUPPORT_FLAGS } from '@duncit/utils';
import SupportShell from './SupportShell';
import CallbackContent from './CallbackContent';
import SupportFeatureOff from './SupportFeatureOff';
import { useTranslation } from '../../i18n/useTranslation';
import { useFeatureFlag } from '../../hooks/useFeatureFlag';

// Callback requests are not tied to a pod — no pod picker here (the team calls
// the user back about anything).
export default function CallbackPage() {
  const { t } = useTranslation();
  const callbackOn = useFeatureFlag(SUPPORT_FLAGS.CALLBACK_REQUEST, true);
  return (
    <SupportShell title={t('mweb.common.callbackRequest')} backTo="/support">
      {callbackOn ? <CallbackContent selected={null} /> : <SupportFeatureOff />}
    </SupportShell>
  );
}
