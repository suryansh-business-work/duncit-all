import { SUPPORT_FLAGS } from '@duncit/utils';
import PodScopedPage from './PodScopedPage';
import SosContent from './SosContent';
import SupportShell from './SupportShell';
import SupportFeatureOff from './SupportFeatureOff';
import { useFeatureFlag } from '../../hooks/useFeatureFlag';

export default function SosPage() {
  const sosOn = useFeatureFlag(SUPPORT_FLAGS.SOS, true);
  if (!sosOn) {
    return (
      <SupportShell title="SOS" backTo="/support">
        <SupportFeatureOff />
      </SupportShell>
    );
  }
  return (
    <PodScopedPage title="SOS">
      {(selected) => <SosContent selected={selected} />}
    </PodScopedPage>
  );
}
