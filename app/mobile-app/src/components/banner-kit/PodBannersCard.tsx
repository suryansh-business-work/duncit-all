import { Spinner, Text, YStack } from 'tamagui';

import { LoadErrorNotice } from '@/components/club-admin/LoadErrorNotice';
import { useBannerPods, type BannerPodsFilter } from '@/hooks/useBannerPods';
import { useTranslation } from '@/hooks/useTranslation';
import { fireAndForget } from '@/utils/fire-and-forget';
import { PodBannerRow } from './PodBannerRow';

/**
 * Banners — a partner's upcoming pods, soonest first, each with Make banners:
 * the RN twin of @duncit/shell's PodBannersPanel. The slides are rendered on
 * the server from the pod and its venue's and host's banner kits.
 */
export function PodBannersCard({ filter }: Readonly<{ filter: BannerPodsFilter }>) {
  const { t } = useTranslation();
  const { pods, isLoading, error, refetch } = useBannerPods(filter);

  let body;
  if (isLoading) {
    body = (
      <Spinner
        role="progressbar"
        aria-label={t('mweb.a11y.loading')}
        testID="pod-banners-loading"
        color="$primary"
      />
    );
  } else if (error) {
    body = (
      <LoadErrorNotice
        testID="pod-banners-load-error"
        message={error}
        onRetry={() => fireAndForget(refetch())}
      />
    );
  } else if (pods.length === 0) {
    body = (
      <Text testID="pod-banners-empty" fontSize={14} color="$muted">
        {t('shell.podBanners.empty')}
      </Text>
    );
  } else {
    body = (
      <YStack gap={16}>
        {pods.map((pod) => (
          <PodBannerRow key={pod.id} pod={pod} />
        ))}
      </YStack>
    );
  }

  return (
    <YStack gap={12} testID="pod-banners-card">
      {body}
    </YStack>
  );
}
