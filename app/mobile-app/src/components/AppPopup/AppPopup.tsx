import { useEffect, useMemo, useState } from 'react';
import { useWindowDimensions } from 'react-native';
import { YStack } from 'tamagui';
import {
  APP_POPUP_VIEWPORT_GUTTER,
  appPopupImageSize,
  appPopupLimits,
  isPopupDismissed,
  type AppPopupSize,
} from '@duncit/utils';

import { useTranslation } from '@/hooks/useTranslation';
import { useAppPopupDismissal } from '@/hooks/useAppPopupDismissal';
import { AppCampaignChannel, AppCampaignEventKind } from '@/generated/graphql/graphql';
import { DismissAppPopupDocument } from '@/graphql/app-popup';
import { reportAppCampaign } from '@/services/app-campaign';
import { graphqlRequest } from '@/services/graphql.client';
import { useAppPopupStore } from '@/stores/app-popup.store';
import { useAuthStore } from '@/stores/auth.store';
import { fireAndForget } from '@/utils/fire-and-forget';
import { navigationRef } from '@/navigation/navigationRef';
import { openNotificationTarget, resolveNotificationLink } from '@/utils/notification-link';
import { AppPopupCard } from './AppPopupCard';
import { PRESS_STYLE } from '@duncit/buttons-native';

/** Send the guest where the CTA points, reusing the notification link rules so
 * a marketer writes one kind of link for pushes and popups alike. */
function openCta(url: string) {
  const target = resolveNotificationLink(url);
  // An external link needs no navigator; an in-app one waits for it.
  if (target.kind !== 'external' && !navigationRef.isReady()) return;
  openNotificationTarget(navigationRef, target);
}

/**
 * The marketing image shown over everything when the app opens — the Tamagui
 * twin of mWeb's dialog (rule 27): same query, same popup-id dismissal, same
 * card, sized by the same shared rules.
 *
 * The server hands back at most one popup and only for somebody who has not
 * closed it, so there is no eligibility logic here. Closing writes the popup id
 * to this device AND tells the server: the local write is what hides it
 * instantly and survives a failed round trip, the server write is what carries
 * the dismissal to the user's other devices. Both are keyed on the popup id, so
 * the next campaign — a new id — shows again.
 *
 * The overlay is dismissible by design: the ✕ can be turned off per campaign,
 * but tapping the backdrop always closes it, so nobody is trapped behind an ad.
 */
export function AppPopup() {
  const { t } = useTranslation();
  const token = useAuthStore((s) => s.token);
  const offered = useAppPopupStore((s) => s.data)?.activeAppPopup;
  const fetchPopup = useAppPopupStore((s) => s.fetch);
  const [closed, setClosed] = useState(false);
  const [natural, setNatural] = useState<AppPopupSize | null>(null);
  const { width, height } = useWindowDimensions();
  const { ready, dismissed, dismiss } = useAppPopupDismissal();

  // Signed-in only: the audience is a property of the person, so there is
  // nothing to ask for until there is somebody to ask about. This component
  // outlives a sign-out, so the in-session close is cleared alongside the fetch
  // — otherwise the next user to sign in on this phone inherits it.
  useEffect(() => {
    setClosed(false);
    if (token) fireAndForget(fetchPopup());
  }, [token, fetchPopup]);

  const box = useMemo(
    () => appPopupImageSize(natural, appPopupLimits({ width, height })),
    [natural, width, height],
  );

  const popup = closed || !ready || isPopupDismissed(dismissed, offered?.id) ? null : offered;
  // Nobody to say saw it while signing out: the old answer outlives the token by a moment.
  const campaignId = token ? popup?.campaign_id : null;
  useEffect(() => {
    fireAndForget(
      reportAppCampaign({
        channel: AppCampaignChannel.Popup,
        campaignId,
        kind: AppCampaignEventKind.Viewed,
      }),
    );
  }, [campaignId]);
  if (!popup) return null;

  const hide = () => {
    setClosed(true);
    dismiss(popup.id);
  };
  const tellServer = () =>
    fireAndForget(graphqlRequest(DismissAppPopupDocument, { id: popup.id }, { auth: true }));

  const close = () => {
    hide();
    tellServer();
  };

  const onCta = () => {
    hide();
    // Its button first: the close that follows it is then not somebody turning it away.
    fireAndForget(
      reportAppCampaign({
        channel: AppCampaignChannel.Popup,
        campaignId,
        kind: AppCampaignEventKind.Clicked,
        url: popup.cta_url,
      }).finally(tellServer),
    );
    openCta(popup.cta_url);
  };

  return (
    <YStack
      pressStyle={PRESS_STYLE.surface}
      testID="app-popup"
      // It covers the whole app without being a <Modal>, so it has to say so
      // itself: a screen reader must not wander into the screen behind it,
      // and the iOS escape gesture closes it like the backdrop does.
      role="dialog"
      aria-modal
      accessibilityViewIsModal
      onAccessibilityEscape={close}
      position="absolute"
      top={0}
      left={0}
      right={0}
      bottom={0}
      zIndex={9000}
      backgroundColor="rgba(0,0,0,0.78)"
      alignItems="center"
      justifyContent="center"
      padding={APP_POPUP_VIEWPORT_GUTTER}
      onPress={close}
    >
      <AppPopupCard
        imageUrl={popup.image_url}
        box={box}
        ctaLabel={popup.cta_label}
        showCta={Boolean(popup.cta_url)}
        closeLabel={t('mweb.appPopup.close')}
        showClose={popup.close_button_enabled}
        closeHint={t('mweb.appPopup.tapToClose')}
        onClose={close}
        onCta={onCta}
        onImageLoad={setNatural}
      />
    </YStack>
  );
}
