import { Route, Routes } from 'react-router';
import { accountRoutes } from './accountRoutes';
import { coreRoutes } from './coreRoutes';
import { AddressBookPage, CartPage, ChatRoomPage, ChatsPage, CheckoutPage, ClubsPage, ContactsPage, DiscoverNearbyPage, ExplorePage, ForgotPasswordPage, HappeningNearbyPage, LoginPage, NotFoundPage, OrderDetailPage, OrdersHistoryPage, PodOrderingPage, PreviousPodsPage, ProductCheckoutPage, ProductDetailPage, RegisterPage, SavedItemsPage, SearchPage, ShopTabsPage, VenueChatPage } from './lazyPages';
import { partnerRoutes } from './partnerRoutes';
import { redirectIfAuthed, withAuth, withProducts, type AppRoutesProps } from './routeGuards';
import { venueFeedbackRoutes } from './venueFeedbackRoutes';

export default function AppRoutes({ superCategory, locationId, zoneName }: Readonly<AppRoutesProps>) {
  // The Suspense boundary for these lazy pages lives in App, ABOVE the keyed
  // page wrapper — see the note there.
  return (
      <Routes>
        {coreRoutes({ superCategory, locationId, zoneName })}
        {partnerRoutes({ locationId })}
        {accountRoutes()}
        {venueFeedbackRoutes()}
        <Route path="/checkout" element={withAuth(<CheckoutPage />)} />
        <Route path="/checkout/:podId" element={withAuth(<CheckoutPage />)} />
        <Route path="/product-checkout" element={withProducts(<ProductCheckoutPage />)} />
        <Route path="/cart" element={withProducts(<CartPage />)} />
        {/* What decides the order of the pod lists. Public: anybody may read it. */}
        <Route path="/how-pods-are-ordered" element={<PodOrderingPage />} />
        <Route path="/shop" element={withProducts(<ShopTabsPage />)} />
        <Route path="/product/:productId" element={withProducts(<ProductDetailPage />)} />
        <Route path="/orders" element={withProducts(<OrdersHistoryPage />)} />
        <Route path="/orders/:orderId" element={withProducts(<OrderDetailPage />)} />
        <Route path="/address-book" element={withAuth(<AddressBookPage />)} />
        <Route
          path="/explore"
          element={withAuth(
            <ExplorePage
              superCategorySlug={superCategory}
              locationId={locationId}
              zoneName={zoneName}
            />,
          )}
        />
        <Route
          path="/previous-pods"
          element={withAuth(
            <PreviousPodsPage
              superCategorySlug={superCategory}
              locationId={locationId}
              zoneName={zoneName}
            />,
          )}
        />
        <Route
          path="/happening-nearby"
          element={withAuth(
            <HappeningNearbyPage
              superCategorySlug={superCategory}
              locationId={locationId}
              zoneName={zoneName}
            />,
          )}
        />
        <Route path="/discover-nearby" element={withAuth(<DiscoverNearbyPage />)} />
        <Route path="/search" element={withAuth(<SearchPage />)} />
        <Route path="/saved" element={withAuth(<SavedItemsPage />)} />
        <Route path="/contacts" element={withAuth(<ContactsPage />)} />
        <Route
          path="/clubs"
          element={withAuth(
            <ClubsPage superCategorySlug={superCategory} locationId={locationId} zoneName={zoneName} />,
          )}
        />
        <Route path="/chats" element={withAuth(<ChatsPage superCategorySlug={superCategory} />)} />
        <Route path="/chats/club/:id" element={withAuth(<ChatRoomPage kind="CLUB" />)} />
        <Route path="/chats/:id" element={withAuth(<ChatRoomPage />)} />
        <Route path="/venue-chat/:podId" element={withAuth(<VenueChatPage />)} />
        <Route path="/register" element={redirectIfAuthed(<RegisterPage />)} />
        {/* The chosen sign-in method is a place too, so Back returns to the options. */}
        <Route path="/login" element={redirectIfAuthed(<LoginPage />)} />
        <Route path="/login/with-password" element={redirectIfAuthed(<LoginPage />)} />
        <Route path="/login/with-otp" element={redirectIfAuthed(<LoginPage />)} />
        <Route path="/forgot-password" element={redirectIfAuthed(<ForgotPasswordPage />)} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
  );
}
