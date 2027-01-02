import { useCallback, useRef, useState } from 'react';
import { useWindowDimensions, type LayoutChangeEvent, type ScrollView } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useRoute, type RouteProp } from '@react-navigation/native';
import { YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';

import { DuncitButton } from '@/components/DuncitButton';
import { ImageViewerModal } from '@/components/ImageViewerModal';
import { PinnedBottomBar } from '@/components/PinnedBottomBar';
import { RefreshScrollView } from '@/components/PullToRefresh';
import { HeroCarousel } from '@/components/details/DetailHero';
import { VenueImagesGrid } from '@/components/details/VenueImagesGrid';
import { VenueVideosSection } from '@/components/details/VenueVideosSection';
import { VenuePodsSection } from '@/components/details/VenuePodsSection';
import { VenueHostTermsCard } from '@/components/details/VenueHostTermsCard';
import { CartOpensMenu } from '@/components/details/venue/CartOpensMenu';
import { VenueFoodPreview } from '@/components/details/venue/VenueFoodPreview';
import { VenueInfoCard } from '@/components/details/venue/VenueInfoCard';
import { VenueOffers } from '@/components/details/venue/VenueOffers';
import { VenueSummary } from '@/components/details/venue/VenueSummary';
import { OwnPublicPageNotice } from '@/components/public-page/OwnPublicPageNotice';
import { FOOD_CART_BUTTON_SPACE } from '@/components/details/venue-food/FoodCartBar';
import { VenueFoodMenuSection } from '@/components/details/venue-food/VenueFoodMenuSection';
import { VenueFoodOrderingScope } from '@/components/details/venue-food/VenueFoodOrderingScope';
import { VenueDuncitRatingCard } from '@/components/venue-feedback/VenueDuncitRatingCard';
import type { ClubPod } from '@/hooks/useDetails';
import type { PublicVenueDetails as PublicVenue } from '@/hooks/useHostsVenues';
import { useMeasuredHeight } from '@/hooks/useMeasuredHeight';
import { useOwnPublicPage } from '@/hooks/useOwnPublicPage';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import type { VenueDuncitRating } from '@/hooks/useVenueFeedback';
import type { RootStackParamList } from '@/navigation/types';
import { Reveal } from '@/animations/Reveal';

/** The scroll body's side padding — the hero spans the width inside it. */
const PAGE_PADDING = spacing.screen;

interface Props {
  venue: PublicVenue;
  gallery: string[];
  /** Re-read the venue — the food menu asks for it when a dish has left the menu. */
  onRefresh: () => Promise<unknown>;
}

/**
 * The scrollable venue body. A guest who came to order (a table sticker, or a
 * cart already started) gets the full menu; everyone else sees a short rail of
 * dishes that opens it, with "Order food" pinned below. mWeb twin:
 * VenueDetailsPage/VenueDetailsBody.
 */
export function VenueDetailsContent({ venue, gallery, onRefresh }: Readonly<Props>) {
  const { brand, onPrimary } = useThemeColors();
  const { t } = useTranslation();
  const params = useRoute<RouteProp<RootStackParamList, 'VenueDetails'>>().params;
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);
  const [menuAsked, setMenuAsked] = useState(false);
  const [pods, setPods] = useState<ClubPod[]>([]);
  const [rating, setRating] = useState<VenueDuncitRating | null>(null);
  const scrollRef = useRef<ScrollView>(null);
  const jumping = useRef(false);
  const { width: windowWidth } = useWindowDimensions();
  const ownPage = useOwnPublicPage(venue.owner_user_id);

  const serves = Boolean(venue.offers_food);
  const menuOpen =
    serves && (menuAsked || Boolean(params?.table || params?.qr) || venue.food_menu.length === 0);
  const preview = serves && !menuOpen;
  const showMenu = useCallback(() => setMenuAsked(true), []);
  const openMenu = () => {
    jumping.current = true;
    showMenu();
  };
  const jumpToMenu = (event: LayoutChangeEvent) => {
    if (!jumping.current) return;
    jumping.current = false;
    scrollRef.current?.scrollTo({ y: event.nativeEvent.layout.y, animated: true });
  };
  // Room under the last row for whatever floats there: the cart button while a
  // menu is open, the pinned bar while it is not.
  const barRoom = useMeasuredHeight();
  const paddingBottom =
    32 + (menuOpen ? FOOD_CART_BUTTON_SPACE : 0) + (preview ? barRoom.height : 0);

  return (
    <VenueFoodOrderingScope venue={venue} onRefresh={onRefresh}>
      {serves ? <CartOpensMenu onOpen={showMenu} /> : null}
      <RefreshScrollView
        ref={scrollRef}
        flex={1}
        contentContainerStyle={{ padding: PAGE_PADDING, gap: 20, paddingBottom }}
      >
        {ownPage ? <OwnPublicPageNotice kind="VENUE" /> : null}
        <Reveal enter={0}>
          <HeroCarousel
            media={gallery.map((url) => ({ url, type: 'IMAGE' }))}
            width={windowWidth - PAGE_PADDING * 2}
            height={240}
            placeholder={<MaterialIcons name="storefront" size={44} color={brand} />}
            onOpen={setViewerIndex}
          />
        </Reveal>
        <Reveal enter={1}>
          <VenueSummary venue={venue} rating={rating} />
        </Reveal>
        <VenueInfoCard venue={venue} pods={pods} />
        {menuOpen ? (
          <YStack testID="venue-menu-open" onLayout={jumpToMenu}>
            <VenueFoodMenuSection venue={venue} />
          </YStack>
        ) : null}
        {/* Requesting an event of yourself makes no sense, so the owner gets no request card. */}
        <VenuePodsSection
          venueId={venue.id}
          venueName={ownPage ? undefined : venue.venue_name}
          onLoaded={setPods}
        />
        {preview ? <VenueFoodPreview venue={venue} onOpen={openMenu} /> : null}
        <VenueOffers venue={venue} />
        <VenueImagesGrid images={gallery} onOpen={setViewerIndex} />
        <VenueVideosSection videos={venue.videos} venueName={venue.venue_name} />
        {/* Duncit's own rating of the venue; a Google rating is never shown to guests. */}
        <VenueDuncitRatingCard venueId={venue.id} onLoaded={setRating} />
        {/* Hosts only: the venue's fees and minimums, and the way to start a pod here. */}
        <VenueHostTermsCard venueId={venue.id} />

        <ImageViewerModal
          images={gallery}
          index={viewerIndex}
          onClose={() => setViewerIndex(null)}
        />
      </RefreshScrollView>
      {preview ? (
        <PinnedBottomBar testID="venue-bottom-bar" onLayout={barRoom.onLayout}>
          <YStack flex={1}>
            <DuncitButton
              testID="venue-order-food"
              label={t('mweb.venueDetailsPage.orderFood')}
              icon={<MaterialIcons name="restaurant-menu" size={18} color={onPrimary} />}
              fullWidth
              onPress={openMenu}
            />
          </YStack>
        </PinnedBottomBar>
      ) : null}
    </VenueFoodOrderingScope>
  );
}
