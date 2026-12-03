import { Spinner, Text, YStack } from 'tamagui';
import { logs } from '@duncit/logs';

import { LoadErrorNotice } from '@/components/club-admin/LoadErrorNotice';
import { SurfaceCard } from '@/components/SurfaceCard';
import { BannerKitForm, type BannerKitEntity } from '@/forms/banner-kit';
import { useBannerKit } from '@/hooks/useBannerKit';
import { useTranslation } from '@/hooks/useTranslation';
import { fireAndForget } from '@/utils/fire-and-forget';

interface Props {
  entity: BannerKitEntity;
  /** The picked venue's id; a host reads their own kit. */
  venueId?: string;
}

/**
 * A venue's or a host's banner kit, read and saved by its owner — the RN twin
 * of @duncit/shell's BannerKitPanel (mode "owner"). Loading, a failed read
 * (with Try again) and a missing record each say so. The server decides who
 * may save, never this card.
 */
export function BannerKitCard({ entity, venueId }: Readonly<Props>) {
  const { t } = useTranslation();
  const { record, isLoading, error, refetch, save } = useBannerKit(entity, venueId);

  let body;
  if (isLoading && !record) {
    body = (
      <Spinner
        role="progressbar"
        aria-label={t('mweb.a11y.loading')}
        testID="banner-kit-loading"
        color="$primary"
      />
    );
  } else if (error) {
    body = (
      <LoadErrorNotice
        testID="banner-kit-load-error"
        message={error}
        onRetry={() => fireAndForget(refetch())}
      />
    );
  } else if (record) {
    body = (
      <BannerKitForm
        entity={entity}
        name={record.name}
        kit={record.banner_kit}
        onSave={async (input) => {
          try {
            await save(record.id, input);
          } catch (e) {
            logs.mobileApp.warn('bannerKit', 'save', { error: e, entity, id: record.id });
            throw e;
          }
        }}
      />
    );
  } else {
    body = (
      <Text role="status" testID="banner-kit-not-found" fontSize={13} color="$warning">
        {t('ui.queryGuard.notFound')}
      </Text>
    );
  }

  return (
    <SurfaceCard gap={12} testID="banner-kit-card">
      <YStack gap={4}>
        <Text fontSize={16} fontWeight="700" color="$color" role="heading">
          {t('shell.bannerKit.title')}
        </Text>
        <Text fontSize={13} color="$muted">
          {t('shell.bannerKit.subtitle')}
        </Text>
      </YStack>
      {body}
    </SurfaceCard>
  );
}
