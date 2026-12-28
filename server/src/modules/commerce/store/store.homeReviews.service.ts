import { displayFrom, userDisplayMap } from '@modules/access/user/user.display';
import { ProductReviewModel, SHOWN_REVIEWS } from '@modules/venues/productReview/productReview.model';
import { listedFilter } from './store.catalog.service';
import { homeFeedback } from './store.feedback.service';
import { listingOf } from './store.product';
import { StoreProductModel } from './storeProduct.model';

const SHOWN = 12;
const MIN_RATING = 4;

const firstName = (name: string) => name.split(' ')[0];

/** Approved product reviews of 4 and 5 stars that carry words, newest first. */
async function productReviews() {
  const products = await StoreProductModel.find(listedFilter()).select('product_name images store').lean();
  const productOf = new Map(products.map((product) => [String(product._id), product]));
  const reviews = await ProductReviewModel.find({ ...SHOWN_REVIEWS, product_id: { $in: products.map((p) => p._id) }, rating: { $gte: MIN_RATING }, comment: { $ne: '' } })
    .sort({ created_at: -1 })
    .limit(SHOWN)
    .lean();
  const people = await userDisplayMap(reviews.map((review) => String(review.user_id)));
  return reviews.map((review) => {
    // Only reviews of these products were read.
    const product = productOf.get(String(review.product_id)) as (typeof products)[number];
    const listing = listingOf(product);
    return {
      id: String(review._id),
      rating: review.rating,
      comment: review.comment,
      reviewer: firstName(displayFrom(people, review.user_id).name),
      source: 'STORE' as const,
      created_at: review.created_at.toISOString(),
      product_title: listing.title || product.product_name,
      product_slug: listing.slug,
      product_image_url: product.images[0] ?? '',
    };
  });
}

/**
 * What the home page quotes: approved reviews of products and of the store
 * itself, newest first. A shopper shows by first name only, as the section is
 * public; one an operator added carries the name and source they gave.
 */
export async function storeHomeReviews() {
  const [ofProducts, ofStore] = await Promise.all([productReviews(), homeFeedback(SHOWN)]);
  const aboutStore = ofStore.map(({ id, rating, comment, name, source, by_shopper, created_at }) => ({
    id,
    rating,
    comment,
    reviewer: by_shopper ? firstName(name) : name,
    source,
    created_at,
    product_title: '',
    product_slug: '',
    product_image_url: '',
  }));
  return [...ofProducts, ...aboutStore].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, SHOWN);
}
