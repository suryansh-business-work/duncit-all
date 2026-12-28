import { Navigate, useNavigate, useParams } from 'react-router';
import { useTranslation } from '@duncit/shell';
import { DuncitTabs } from '@duncit/tabs';
import FeedbackPanel from './FeedbackPanel';
import ProductReviewsPanel from './ProductReviewsPanel';

const PANELS = { products: ProductReviewsPanel, store: FeedbackPanel } as const;
type ReviewsTab = keyof typeof PANELS;
export const reviewsTabPath = (tab: ReviewsTab): string => `/reviews/${tab}`;
const isReviewsTab = (tab: string | undefined): tab is ReviewsTab => tab !== undefined && Object.hasOwn(PANELS, tab);

/** What shoppers said: about a product, or about the store. Nothing new shows until it is approved here. */
export default function ReviewsPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { tab } = useParams<{ tab: string }>();
  if (!isReviewsTab(tab)) return <Navigate to={reviewsTabPath('products')} replace />;
  const Panel = PANELS[tab];
  return (
    <Panel
      tabs={
        <DuncitTabs
          items={[
            { value: 'products', label: t('ecommPortal.reviews.tabProducts') },
            { value: 'store', label: t('ecommPortal.reviews.tabStore') },
          ]}
          value={tab}
          onChange={(next) => navigate(reviewsTabPath(next as ReviewsTab), { replace: true })}
          aria-label={t('ecommPortal.nav.reviews')}
        />
      }
    />
  );
}
