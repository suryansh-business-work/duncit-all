import type { ReactElement } from 'react';
import { Navigate, Route, Routes } from 'react-router';
import { createAuthed, ProfilePage } from '@duncit/shell';
import { runtime } from './runtime';
import DashboardPage from './pages/dashboard';
import OrdersPage from './pages/orders/OrdersPage';
import OrderDetailPage from './pages/orders/order-detail';
import NeedsActionPage from './pages/shipping/NeedsActionPage';
import ShiprocketPage from './pages/shipping/ShiprocketPage';
import CodLedgerPage from './pages/shipping/CodLedgerPage';
import ReturnsPage from './pages/returns/ReturnsPage';
import ReturnDetailPage from './pages/returns/return-detail';
import CustomersPage from './pages/customers/CustomersPage';
import CustomerDetailPage from './pages/customers/CustomerDetailPage';
import ProductsPage from './pages/products/ProductsPage';
import ProductEditorPage from './pages/products/product-editor';
import PetTypesPage from './pages/pet-types/PetTypesPage';
import BrandsPage from './pages/brands/BrandsPage';
import CategoriesPage from './pages/categories/CategoriesPage';
import FiltersPage from './pages/filters/FiltersPage';
import CollectionsPage from './pages/collections/CollectionsPage';
import CollectionEditorPage from './pages/collections/collection-editor';
import SectionsPage from './pages/sections/SectionsPage';
import { sectionsTabPath } from './pages/sections/sections-tabs';
import BannersPage, { bannersTabPath } from './pages/banners/BannersPage';
import BlogPage from './pages/blog/BlogPage';
import OccasionsPage from './pages/occasions/OccasionsPage';
import ReviewsPage, { reviewsTabPath } from './pages/reviews/ReviewsPage';
import BreedsPage from './pages/breeds/BreedsPage';
import CombosPage from './pages/combos/CombosPage';
import OfferPopupPage from './pages/offer-popup/OfferPopupPage';
import CouponsPage from './pages/coupons/CouponsPage';
import ServiceablePincodesPage from './pages/serviceable-pincodes/ServiceablePincodesPage';
import CartsPage from './pages/carts/CartsPage';
import StockAlertsPage from './pages/stock-alerts/StockAlertsPage';
import AutoshipPage from './pages/autoship/AutoshipPage';
import NewsletterPage from './pages/newsletter/NewsletterPage';
import SettingsPage from './pages/settings/SettingsPage';
import PagesPage from './pages/pages/PagesPage';
import ComplaintsPage from './pages/legal/ComplaintsPage';
import LegalDetailsPage from './pages/legal/LegalDetailsPage';
import PaymentLogsPage from './pages/logs/PaymentLogsPage';
import TicketsPage from './pages/support/TicketsPage';
import TicketDetailPage from './pages/support/ticket-detail';

const authed = createAuthed({
  getToken: runtime.session.getToken,
  wrap: (el) => <runtime.AppShell>{el}</runtime.AppShell>,
});

/** Every signed-in route — exactly the sidebar's destinations plus their detail pages. */
const SIGNED_IN: ReadonlyArray<{ path: string; element: ReactElement }> = [
  { path: '/', element: <DashboardPage /> },
  { path: '/orders', element: <OrdersPage /> },
  { path: '/orders/:id', element: <OrderDetailPage /> },
  { path: '/shipping', element: <ShiprocketPage /> },
  { path: '/shipping/needs-action', element: <NeedsActionPage /> },
  { path: '/shipping/cod', element: <CodLedgerPage /> },
  { path: '/shipping/pincodes', element: <ServiceablePincodesPage /> },
  { path: '/returns', element: <ReturnsPage /> },
  { path: '/returns/:id', element: <ReturnDetailPage /> },
  { path: '/customers', element: <CustomersPage /> },
  { path: '/customers/:email', element: <CustomerDetailPage /> },
  { path: '/products', element: <ProductsPage /> },
  { path: '/products/new', element: <ProductEditorPage /> },
  { path: '/products/:id', element: <ProductEditorPage /> },
  { path: '/pet-types', element: <PetTypesPage /> },
  { path: '/categories', element: <CategoriesPage /> },
  { path: '/brands', element: <BrandsPage /> },
  { path: '/filters', element: <FiltersPage /> },
  { path: '/collections', element: <CollectionsPage /> },
  { path: '/collections/new', element: <CollectionEditorPage /> },
  { path: '/collections/:id', element: <CollectionEditorPage /> },
  { path: '/sections', element: <Navigate to={sectionsTabPath('home')} replace /> },
  { path: '/sections/:tab', element: <SectionsPage /> },
  // The old Home page builder is now the Sections console's Home tab; old bookmarks still land there.
  { path: '/home-page', element: <Navigate to={sectionsTabPath('home')} replace /> },
  { path: '/banners', element: <Navigate to={bannersTabPath('strips')} replace /> },
  { path: '/banners/:tab', element: <BannersPage /> },
  { path: '/blog', element: <BlogPage /> },
  { path: '/occasions', element: <OccasionsPage /> },
  { path: '/reviews', element: <Navigate to={reviewsTabPath('products')} replace /> },
  { path: '/reviews/:tab', element: <ReviewsPage /> },
  { path: '/breeds', element: <BreedsPage /> },
  { path: '/coupons', element: <CouponsPage /> },
  { path: '/combos', element: <CombosPage /> },
  { path: '/offer-popup', element: <OfferPopupPage /> },
  { path: '/carts', element: <CartsPage /> },
  { path: '/stock-alerts', element: <StockAlertsPage /> },
  { path: '/autoship', element: <AutoshipPage /> },
  { path: '/newsletter', element: <NewsletterPage /> },
  { path: '/pages', element: <PagesPage /> },
  { path: '/legal/complaints', element: <ComplaintsPage /> },
  { path: '/legal/details', element: <LegalDetailsPage /> },
  { path: '/logs/payments', element: <PaymentLogsPage /> },
  { path: '/support', element: <TicketsPage /> },
  { path: '/support/:id', element: <TicketDetailPage /> },
  { path: '/settings', element: <SettingsPage /> },
  { path: '/profile', element: <ProfilePage /> },
];

/** The E-commerce console: the Duncit Pet Store's operators' side. */
export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<runtime.LoginPage />} />
      {SIGNED_IN.map(({ path, element }) => (
        <Route key={path} path={path} element={authed(element)} />
      ))}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
