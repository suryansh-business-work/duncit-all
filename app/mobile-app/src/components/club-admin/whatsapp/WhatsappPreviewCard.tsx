import { MaterialIcons } from '@expo/vector-icons';
import { Spinner, Text, YStack } from 'tamagui';

import { radii } from '@duncit/auth-tokens';
import { AppImage } from '@/components/AppImage';
import { DuncitButton } from '@/components/DuncitButton';
import { PinnedActions } from '@/components/PinnedActions';
import { SurfaceCard } from '@/components/SurfaceCard';
import { NoticeCard } from '@/components/attendance/NoticeCard';
import { useClubWhatsappPreview } from '@/hooks/useClubWhatsappPreview';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  clubId: string;
  /** False until the club has a group to post a test into. */
  canTest: boolean;
}

const BANNER_STYLE = { width: '100%', aspectRatio: 16 / 9, borderRadius: radii.xs } as const;

/** A message as it would be posted, line breaks kept, with which one it is under it. */
function MessageBox({
  text,
  kind,
  testID,
}: Readonly<{ text: string; kind: string; testID: string }>) {
  return (
    <SurfaceCard gap={8} marginRight={32} testID={testID}>
      <Text selectable fontSize={14} color="$color" lineHeight={20}>
        {text}
      </Text>
      <Text fontSize={12} color="$muted">
        {kind}
      </Text>
    </SurfaceCard>
  );
}

/** The announcement and the welcome as they would be posted now, and a test into the primary group. */
export function WhatsappPreviewCard({ clubId, canTest }: Readonly<Props>) {
  const { t } = useTranslation();
  const { onPrimary } = useThemeColors();
  const { preview, isLoading, error, sending, result, sendTest } = useClubWhatsappPreview(
    clubId,
    t('mweb.common.somethingWentWrong'),
  );
  const resultText = result?.ok
    ? t('directory.clubs.whatsapp.testSent')
    : t('directory.clubs.whatsapp.testFailed', { vars: { reason: result?.reason ?? '' } });

  return (
    <YStack gap={16} testID="club-wa-preview-card">
      <Text fontSize={13} color="$muted">
        {t('directory.clubs.whatsapp.previewHint')}
      </Text>
      {isLoading ? (
        <Spinner
          role="progressbar"
          aria-label={t('mweb.a11y.loading')}
          testID="club-wa-preview-loading"
          color="$primary"
        />
      ) : null}
      {error ? (
        <YStack role="alert">
          <NoticeCard tone="danger" title={error} testID="club-wa-preview-error" />
        </YStack>
      ) : null}
      {!isLoading && preview && !preview.announcement ? (
        <NoticeCard
          tone="note"
          title={t('directory.clubs.whatsapp.noPod')}
          testID="club-wa-no-pod"
        />
      ) : null}
      {preview?.banner_url ? (
        <AppImage
          source={{ uri: preview.banner_url }}
          style={BANNER_STYLE}
          testID="club-wa-preview-banner"
        />
      ) : null}
      {preview?.announcement ? (
        <MessageBox
          text={preview.announcement}
          kind={t('directory.clubs.whatsapp.announcementTemplate')}
          testID="club-wa-preview-announcement"
        />
      ) : null}
      {preview ? (
        <MessageBox
          text={preview.welcome}
          kind={t('directory.clubs.whatsapp.welcomeTemplate')}
          testID="club-wa-preview-welcome"
        />
      ) : null}
      {result ? (
        <YStack role="alert">
          <NoticeCard
            tone={result.ok ? 'success' : 'danger'}
            title={resultText}
            testID="club-wa-test-result"
          />
        </YStack>
      ) : null}
      <PinnedActions testID="club-wa-test-bar">
        <DuncitButton
          label={t('directory.clubs.whatsapp.sendTest')}
          fullWidth
          icon={<MaterialIcons name="send" size={18} color={onPrimary} />}
          loading={sending}
          disabled={!canTest || sending}
          onPress={() => {
            sendTest().catch(() => undefined);
          }}
          testID="club-wa-send-test"
        />
      </PinnedActions>
    </YStack>
  );
}
