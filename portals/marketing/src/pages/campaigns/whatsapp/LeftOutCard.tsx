import { SectionCard } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import type { CampaignSkipCount } from '../queries';
import SkipReasons from '../shared/SkipReasons';

/** Who does not get it, and why. Nothing when everybody does. */
export default function LeftOutCard({ skips }: Readonly<{ skips: readonly CampaignSkipCount[] }>) {
  const { t } = useTranslation();
  if (skips.length === 0) return null;
  return (
    <SectionCard title={t('marketing.campaigns.column.skipped')}>
      <SkipReasons skips={skips} />
    </SectionCard>
  );
}
