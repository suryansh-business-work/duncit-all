import type { ReactNode } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import type { PublicPageKind, PublicPageLink } from '@duncit/utils';

import { AppImage } from '@/components/AppImage';
import { DuncitButton } from '@/components/DuncitButton';
import { ActionRow } from '@/components/host-manage/ActionRow';
import { RowGroup } from '@/components/host-manage/RowGroup';
import { SurfaceCard } from '@/components/SurfaceCard';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { fireAndForget } from '@/utils/fire-and-forget';
import { usePublicPageActions } from './usePublicPageActions';

const QR_SIZE = 168;
const ICON_SIZE = 18;

interface Props {
  kind: PublicPageKind;
  refId: string | null;
  title: string;
  link: PublicPageLink;
  /** The venue serves food — what the poster and the table label invite guests to. */
  offersFood?: boolean;
  /** The publish card's heading, drawn above the link. */
  header: ReactNode;
  /** The last row of the list under the downloads: the page's numbers. */
  tracking?: ReactNode;
}

/**
 * A published page: the publish card (QR, URL, Share over Copy and Open) and,
 * under it, a card with one row each for the downloads (QR as PNG, printable A4
 * poster as PDF, and a venue's table label) and for the page's numbers. mWeb
 * twin: @duncit/public-page PublishPageCard (rule 27) — the testIDs are shared.
 */
export function PublicPageLinkPanel({
  kind,
  refId,
  title,
  link,
  offersFood = false,
  header,
  tracking,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const { accent, onPrimary } = useThemeColors();
  const actions = usePublicPageActions(kind, refId, title, link, offersFood);
  // Soft buttons paint their label in the accent.
  const icon = (name: keyof typeof MaterialIcons.glyphMap, tint = accent) => (
    <MaterialIcons name={name} size={ICON_SIZE} color={tint} />
  );
  const busy = actions.busy !== null;

  return (
    <YStack gap={16}>
      <SurfaceCard testID="public-page-card" gap={16}>
        {header}
        <YStack testID="public-page-link" gap={12}>
          <YStack alignItems="center" gap={12}>
            <YStack padding={8} borderRadius={16} backgroundColor="$background">
              <AppImage
                testID="public-page-qr"
                source={{ uri: link.qr_data_url }}
                resizeMode="contain"
                style={{ width: QR_SIZE, height: QR_SIZE }}
                accessibilityLabel={t('publicPage.link.qrAlt', { vars: { name: title } })}
              />
            </YStack>
            <Text
              testID="public-page-link-url"
              aria-label={`${t('publicPage.link.label')}: ${link.url}`}
              fontSize={15}
              fontWeight="700"
              color="$color"
              textAlign="center"
              selectable
              numberOfLines={2}
            >
              {link.url}
            </Text>
          </YStack>
          <DuncitButton
            testID="public-page-share-link"
            label={t('publicPage.link.share')}
            fullWidth
            icon={icon('share', onPrimary)}
            onPress={() => fireAndForget(actions.share())}
          />
          <XStack gap={8}>
            <YStack flex={1}>
              <DuncitButton
                testID="public-page-copy-link"
                label={t('publicPage.link.copy')}
                variant="soft"
                fullWidth
                icon={icon('content-copy')}
                onPress={() => fireAndForget(actions.copy())}
              />
            </YStack>
            <YStack flex={1}>
              <DuncitButton
                testID="public-page-open-link"
                label={t('publicPage.link.open')}
                variant="soft"
                fullWidth
                icon={icon('open-in-new')}
                onPress={() => fireAndForget(actions.open())}
              />
            </YStack>
          </XStack>
        </YStack>
      </SurfaceCard>
      <RowGroup>
        <ActionRow
          testID="public-page-download-qr"
          icon="qr-code-2"
          label={t('publicPage.link.downloadQr')}
          tint={accent}
          disabled={busy}
          onPress={() => fireAndForget(actions.downloadQr())}
        />
        <ActionRow
          testID="public-page-download-poster"
          icon="picture-as-pdf"
          label={
            actions.busy === 'poster'
              ? t('publicPage.link.preparingPoster')
              : t('publicPage.link.downloadPoster')
          }
          tint={accent}
          disabled={busy}
          onPress={() => fireAndForget(actions.downloadPoster())}
        />
        {kind === 'VENUE' ? (
          <ActionRow
            testID="public-page-download-table-label"
            icon="table-restaurant"
            label={
              actions.busy === 'label'
                ? t('publicPage.link.preparingTableLabel')
                : t('publicPage.link.downloadTableLabel')
            }
            tint={accent}
            disabled={busy}
            onPress={() => fireAndForget(actions.downloadTableLabel())}
          />
        ) : null}
        {tracking}
      </RowGroup>
      {actions.notice ? (
        <Text
          testID="public-page-notice"
          role={actions.notice.tone === 'danger' ? 'alert' : 'status'}
          fontSize={13}
          color={actions.notice.tone === 'danger' ? '$danger' : '$success'}
        >
          {actions.notice.text}
        </Text>
      ) : null}
    </YStack>
  );
}
