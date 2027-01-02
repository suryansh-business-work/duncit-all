import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import type { PublicPageKind } from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import { PrimaryButton } from '@/components/PrimaryButton';
import { Skeleton } from '@/components/Skeleton';
import { SurfaceCard } from '@/components/SurfaceCard';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { fireAndForget } from '@/utils/fire-and-forget';
import { PublicPageLinkPanel } from './PublicPageLinkPanel';
import { PageTrackingRow } from './PageTrackingRow';
import { usePublicPage, type PublicPageState } from './usePublicPage';

interface Props {
  kind: PublicPageKind;
  /** The venue id for a VENUE page; ignored for HOST (the signed-in user). */
  refId?: string | null;
  /** The venue or host name — the share message and the download file names. */
  title: string;
}

function CardHeader({ kind, published }: Readonly<{ kind: PublicPageKind; published: boolean }>) {
  const { t } = useTranslation();
  const { accent, onSuccess } = useThemeColors();
  const venue = kind === 'VENUE';
  return (
    <XStack gap={12} alignItems="flex-start">
      <YStack
        width={44}
        height={44}
        borderRadius={22}
        alignItems="center"
        justifyContent="center"
        backgroundColor="$soft"
      >
        <MaterialIcons name="public" size={22} color={accent} />
      </YStack>
      <YStack flex={1} gap={4}>
        <XStack alignItems="flex-start" justifyContent="space-between" gap={8}>
          <Text
            testID="public-page-title"
            role="heading"
            flexShrink={1}
            fontSize={18}
            fontWeight="700"
            color="$color"
          >
            {venue ? t('publicPage.card.venueTitle') : t('publicPage.card.hostTitle')}
          </Text>
          {published ? (
            <XStack
              testID="public-page-published"
              alignItems="center"
              gap={4}
              paddingHorizontal={8}
              paddingVertical={4}
              borderRadius={999}
              backgroundColor="$success"
            >
              <MaterialIcons name="check-circle" size={14} color={onSuccess} />
              <Text fontSize={12} fontWeight="600" color="$onSuccess">
                {t('publicPage.card.published')}
              </Text>
            </XStack>
          ) : null}
        </XStack>
        <Text fontSize={13} color="$muted">
          {venue ? t('publicPage.card.venueSubtitle') : t('publicPage.card.hostSubtitle')}
        </Text>
      </YStack>
    </XStack>
  );
}

/** Everything before there is a link to show: loading, a failed read, Publish. */
function CardBody({ page }: Readonly<{ page: PublicPageState }>) {
  const { t } = useTranslation();
  const { insights, isLoading, errorKey } = page;

  if (!insights && isLoading) {
    return (
      <YStack testID="public-page-loading" gap={8} aria-busy>
        <Skeleton height={20} width="60%" />
        <Skeleton height={44} />
        <Skeleton height={120} />
      </YStack>
    );
  }
  if (!insights || errorKey) {
    return (
      <YStack testID="public-page-error" gap={8}>
        <Text role="alert" fontSize={14} color="$danger">
          {t(errorKey ?? 'publicPage.card.loadFailed')}
        </Text>
        <DuncitButton
          testID="public-page-retry"
          label={t('publicPage.card.retry')}
          variant="outline"
          tone="neutral"
          size="sm"
          onPress={page.retry}
        />
      </YStack>
    );
  }
  return (
    <YStack gap={8}>
      <PrimaryButton
        testID="public-page-publish"
        label={page.publishing ? t('publicPage.card.publishing') : t('publicPage.card.publish')}
        loading={page.publishing}
        onPress={() => fireAndForget(page.publish())}
      />
      {page.publishErrorKey ? (
        <Text testID="public-page-publish-error" role="alert" fontSize={13} color="$danger">
          {t(page.publishErrorKey)}
        </Text>
      ) : null}
    </YStack>
  );
}

/**
 * "Publish your venue / host page" for Venue Studio and Host Studio: Publish
 * mints a tracked duncit.com link to a public page; once published the owner
 * gets the link, its QR, a printable A4 poster and the page's tracking
 * numbers. mWeb twin: public-page/PublishPageCard (rule 27, same testIDs).
 */
export function PublishPageCard({ kind, refId = null, title }: Readonly<Props>) {
  const page = usePublicPage(kind, refId);
  const { insights, errorKey, isLoading } = page;
  const header = <CardHeader kind={kind} published={insights?.published === true} />;

  if (insights?.published && insights.link && !errorKey) {
    return (
      <PublicPageLinkPanel
        kind={kind}
        refId={refId}
        title={title}
        link={insights.link}
        offersFood={insights.offers_food === true}
        header={header}
        tracking={
          <PageTrackingRow
            insights={insights}
            days={page.days}
            onDaysChange={page.setDays}
            refreshing={isLoading}
          />
        }
      />
    );
  }
  return (
    <SurfaceCard testID="public-page-card" gap={16}>
      {header}
      <CardBody page={page} />
    </SurfaceCard>
  );
}
