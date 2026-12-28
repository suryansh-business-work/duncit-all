import { Route } from 'react-router';
import { AccountPage, CityLaunchPage, ClubDetailsPage, CreatePodPage, FollowPage, FreeJoinSuccessPage, FoodOrdersPage, RentedItemsPage, HomePage, HostApplyPage, HostDashboardPage, HostDraftPodsPage, HostPage, HostRequestedPodsPage, HostYourPodsPage, HostsVenuesPage, MenuPage, NearbyVenuesPage, HostPodChallengesPage, PodAttendancePage, PodChallengeArenaPage, PodDetailsPage, PodFeedbackPage, PodMediaPage, PodPendingPage, PodRequestDetailPage, PostPage, ProfilePage, PublicProfilePage, SurveyGatePage, VenueDetailsPage, VenueFoodItemPage, VenueFoodOrderPage, VenuesPage, VerificationPage, WalletPage } from './lazyPages';
import { MovedRoute, withAuth, type AppRoutesProps } from './routeGuards';
import { MY_RENTED_ITEMS_PATH } from '@duncit/utils';

/** Home, profile, pod and host routes. Rendered as a fragment so `<Routes>` still sees plain `<Route>` children. */
export function coreRoutes({ superCategory, locationId, zoneName }: Readonly<AppRoutesProps>) {
  return (
    <>
        <Route
          path="/"
          element={withAuth(
            <HomePage
              superCategorySlug={superCategory}
              locationId={locationId}
              zoneName={zoneName}
            />,
          )}
        />
        {/* The account menu is a page, not a drawer — Back/refresh just work. */}
        <Route path="/menu" element={withAuth(<MenuPage />)} />
        <Route path="/profile" element={withAuth(<ProfilePage />)} />
        <Route path="/post/:postId" element={withAuth(<PostPage />)} />
        <Route path="/follow" element={withAuth(<FollowPage superCategorySlug={superCategory} />)} />
        <Route path="/account" element={withAuth(<AccountPage />)} />
        <Route path="/club/:clubSlug" element={withAuth(<ClubDetailsPage />)} />
        <Route path="/venue/:venueId" element={<VenueDetailsPage />} />
        {/* A guest's food order from the venue's menu. Public like the menu itself:
            whoever scanned the table's QR has no account, and the order's access
            key (in the link, or remembered on the device) is what opens it. */}
        <Route path="/venue/:venueId/food-order/:orderId" element={<VenueFoodOrderPage />} />
        {/* A dish's own page, opened from its name on the menu — public like the menu. */}
        <Route path="/venue/:venueId/food/:itemId" element={<VenueFoodItemPage />} />
        {/* Your Food Orders. Public: a guest sees the orders this browser placed (their
            keys are remembered); a member also sees every order their account placed. */}
        <Route path="/food-orders" element={<FoodOrdersPage />} />
        <Route path={MY_RENTED_ITEMS_PATH} element={withAuth(<RentedItemsPage />)} />
        {/* A host's published page — public like the venue page; its pods ask
            a signed-out visitor to sign in, carrying the pod through it. */}
        <Route path="/hosts/:handle" element={<HostPage />} />
        {/* A not-yet-launched city's waitlist — the link its "Send this to your
            friends" hands out. Public: signed out, it asks to sign in there. */}
        <Route path="/city-launch/:locationId" element={<CityLaunchPage />} />
        <Route
          path="/venues"
          element={withAuth(
            <VenuesPage locationId={locationId} superCategorySlug={superCategory} />
          )}
        />
        <Route path="/club/:clubSlug/pod/:podSlug" element={withAuth(<PodDetailsPage />)} />
        {/* Where a free pod's instant join lands: the paid booking's
            confirmation, with the ticket download and nothing paid. */}
        <Route path="/pod/:podId/booked" element={withAuth(<FreeJoinSuccessPage />)} />
        {/* The rating link a host shares with their guests. Auth-gated like
            every other page, so an unread link parks in `?redirect` and opens
            straight after sign-in. */}
        <Route path="/pod/:podId/feedback" element={withAuth(<PodFeedbackPage />)} />
        {/* The link a host shares so the people who came can add their photos.
            Signed-in like the rating link: the server answers on who was
            marked present, which it can only do for someone it knows. */}
        <Route path="/pod/:podId/media" element={withAuth(<PodMediaPage />)} />
        {/* The Live Challenge Arena. Public on purpose: a spectator or a
            projector needs no session, and the server decides what each
            viewer may see (signed-in attendees can also vote). */}
        <Route path="/pod/:podId/challenges/:challengeId/live" element={<PodChallengeArenaPage />} />
        <Route path="/u/:handle" element={withAuth(<PublicProfilePage />)} />
        {/* The old partner links open the same application here, as the native app does. */}
        <Route path="/become-host" element={<MovedRoute to="/survey/host" />} />
        <Route path="/register-venue" element={<MovedRoute to="/survey/venue" />} />
        <Route path="/survey/:kind" element={withAuth(<SurveyGatePage />)} />
        <Route path="/hosts-venues" element={withAuth(<HostsVenuesPage />)} />
        <Route path="/host/dashboard" element={withAuth(<HostDashboardPage />)} />
        <Route path="/verification" element={withAuth(<VerificationPage />)} />
        {/* Your Pods split into three pages; the old Your Pods path (notifications,
            shared links, older app builds) lands on Your Pods, query kept. */}
        <Route path="/host/pods" element={withAuth(<HostYourPodsPage />)} />
        <Route path="/host/requested-pods" element={withAuth(<HostRequestedPodsPage />)} />
        <Route path="/host/draft-pods" element={withAuth(<HostDraftPodsPage />)} />
        <Route path="/host/manage" element={<MovedRoute to="/host/pods" />} />
        <Route path="/host/nearby-venues" element={withAuth(<NearbyVenuesPage />)} />
        {/* One Pod Request, for either side — where its notifications link. */}
        <Route path="/pod-requests/:id" element={withAuth(<PodRequestDetailPage />)} />
        <Route
          path="/host/pod/:podId/attendance"
          element={withAuth(<PodAttendancePage />)}
        />
        <Route path="/host/pod/:podId/challenges" element={withAuth(<HostPodChallengesPage />)} />
        <Route path="/host/apply" element={withAuth(<HostApplyPage />)} />
        <Route path="/host/wallet" element={withAuth(<WalletPage />)} />
        <Route path="/create-pod" element={withAuth(<CreatePodPage />)} />
        <Route path="/create-pod/:draftId" element={withAuth(<CreatePodPage />)} />
        <Route path="/host/pod-pending/:podId" element={withAuth(<PodPendingPage />)} />
    </>
  );
}
