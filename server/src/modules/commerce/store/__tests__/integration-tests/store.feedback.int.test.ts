import { Types } from 'mongoose';
import type { GraphQLContext } from '@context';
import * as urlConfigs from '@config/url-configs';
import { ProductOrderModel } from '@modules/commerce/productOrder/productOrder.model';
import { UserModel } from '@modules/access/user/user.model';
import { ProductReviewModel } from '@modules/venues/productReview/productReview.model';
import { storeAdminCatalogService } from '../../store.admin.catalog.service';
import { storeAdminFeedbackService } from '../../store.feedback.service';
import { ratingsFor } from '../../store.catalog.service';
import { storeHomeReviews } from '../../store.homeReviews.service';
import { storeResolvers } from '../../store.resolver';
import { StoreProductModel } from '../../storeProduct.model';

/**
 * Reviews and who decides on them. Any signed-in shopper may write one; none
 * shows, or counts in a rating, until the store's team approves it.
 */

const isTest = jest.spyOn(urlConfigs, 'isTestServer');

let seq = 0;
async function shopper(first_name = 'Neha', last_name = 'Sharma') {
  const _id = new Types.ObjectId();
  await UserModel.collection.insertOne({ _id, profile: { first_name, last_name } } as never);
  return { id: String(_id), ctx: { user: { id: String(_id), roles: ['USER'] } } as unknown as GraphQLContext };
}
const product = (over: Record<string, unknown> = {}) => {
  seq += 1;
  return StoreProductModel.create({ product_name: `Harness ${seq}`, sku: `R-${seq}`, unit_cost: 499, inventory_count: 5, status: 'PUBLISHED', images: ['https://img.duncit.com/h.jpg'], store: { slug: `harness-${seq}` }, ...over });
};
const { storeSubmitReview, storeSubmitFeedback } = storeResolvers.Mutation;
const review = (ctx: GraphQLContext, product_id: string, over: Record<string, unknown> = {}) => storeSubmitReview(undefined, { input: { product_id, rating: 5, comment: 'Fits well', ...over } }, ctx);

beforeEach(() => isTest.mockResolvedValue(false));
afterAll(() => isTest.mockRestore());

describe('a product review', () => {
  it('waits for approval, and only its writer sees it until then', async () => {
    const { ctx } = await shopper();
    const item = await product();
    const id = String(item._id);
    const sent = await review(ctx, id);
    expect(sent).toMatchObject({ status: 'PENDING', verified_buyer: false });
    const seenBy = (viewer: GraphQLContext) => storeResolvers.Query.storeProductReviews(undefined, { product_id: id }, viewer);
    const visitor = { user: null } as unknown as GraphQLContext;
    expect(await seenBy(ctx)).toHaveLength(1);
    expect(await seenBy(visitor)).toEqual([]);
    expect((await ratingsFor([item._id])).size).toBe(0);
    expect(await storeHomeReviews()).toEqual([]);

    const { rows } = await storeAdminCatalogService.reviewsTable();
    expect(rows).toEqual([expect.objectContaining({ user_name: 'Neha Sharma', status: 'PENDING', verified_buyer: false })]);
    await storeAdminCatalogService.setReviewStatus(rows[0].id, 'APPROVED');
    expect(await seenBy(visitor)).toHaveLength(1);
    expect((await ratingsFor([item._id])).get(id)).toEqual({ average: 5, count: 1 });

    // Rewritten, it has to be read again.
    await review(ctx, id, { comment: 'Changed my mind', rating: 1 });
    expect(await seenBy(visitor)).toEqual([]);
  });

  it('says so when the store delivered the product to them', async () => {
    const { id: buyer, ctx } = await shopper();
    const item = await product();
    await ProductOrderModel.collection.insertOne({ channel: 'PET_STORE', buyer_id: new Types.ObjectId(buyer), fulfilment_status: 'DELIVERED', line_items: [{ product_id: item._id }] } as never);
    expect(await review(ctx, String(item._id))).toMatchObject({ verified_buyer: true });
  });

  it('is refused for a product that is not on the shelf, and from someone signed out', async () => {
    const { ctx } = await shopper();
    const draft = await product({ status: 'DRAFT' });
    await expect(review(ctx, String(draft._id))).rejects.toThrow('That product is not in the store');
    await expect(review({ user: null } as unknown as GraphQLContext, String(draft._id))).rejects.toMatchObject({ extensions: { code: 'UNAUTHENTICATED' } });
  });

  it('tells the operator when the review is gone', async () => {
    await expect(storeAdminCatalogService.setReviewStatus(new Types.ObjectId().toHexString(), 'APPROVED')).rejects.toThrow('Review not found');
  });

  it('shows one from before moderation as approved', async () => {
    const { id } = await shopper();
    const item = await product();
    await ProductReviewModel.collection.insertOne({ product_id: item._id, user_id: new Types.ObjectId(id), rating: 4, comment: 'Old but good', created_at: new Date() } as never);
    expect((await storeAdminCatalogService.reviewsTable()).rows[0]).toMatchObject({ status: 'APPROVED', verified_buyer: false });
    expect(await storeHomeReviews()).toEqual([
      { id: expect.any(String), rating: 4, comment: 'Old but good', reviewer: 'Neha', source: 'STORE', created_at: expect.any(String), product_title: item.product_name, product_slug: item.store.slug, product_image_url: 'https://img.duncit.com/h.jpg' },
    ]);
  });
});

describe('the home quote of a product review', () => {
  it('uses the title the store shows, and no picture when the product has none', async () => {
    const { ctx } = await shopper();
    const item = await product({ images: [], store: { slug: 'soft-harness', title: 'Soft harness' } });
    await review(ctx, String(item._id));
    await ProductReviewModel.updateMany({}, { $set: { status: 'APPROVED' } });
    expect(await storeHomeReviews()).toEqual([expect.objectContaining({ product_title: 'Soft harness', product_slug: 'soft-harness', product_image_url: '' })]);
  });
});

describe('the home quotes together', () => {
  it('mixes reviews of products and of the store, newest first', async () => {
    const { id } = await shopper();
    const item = await product();
    await ProductReviewModel.collection.insertOne({ product_id: item._id, user_id: new Types.ObjectId(id), rating: 5, comment: 'Older', status: 'APPROVED', created_at: new Date(Date.now() - 60_000) } as never);
    await storeAdminFeedbackService.save(null, { name: 'Neha', rating: 5, comment: 'Newer', source: 'EMAIL' });
    expect((await storeHomeReviews()).map((quote) => quote.comment)).toEqual(['Newer', 'Older']);
  });
});

describe('a review of the store', () => {
  const send = (ctx: GraphQLContext, input: Record<string, unknown>) => storeSubmitFeedback(undefined, { input }, ctx);

  it('is one per shopper and waits again each time it changes', async () => {
    const { ctx } = await shopper();
    await send(ctx, { rating: 5, comment: 'Quick delivery' });
    const [sent] = await storeAdminFeedbackService.list();
    expect(sent).toMatchObject({ name: 'Neha Sharma', source: 'STORE', status: 'PENDING', by_shopper: true });
    await storeAdminFeedbackService.setStatus(sent.id, 'APPROVED');
    expect(await storeHomeReviews()).toEqual([expect.objectContaining({ reviewer: 'Neha', comment: 'Quick delivery', source: 'STORE', product_slug: '' })]);

    await send(ctx, { rating: 4, comment: 'Still quick' });
    expect(await storeAdminFeedbackService.list('PENDING')).toHaveLength(1);
    expect(await storeHomeReviews()).toEqual([]);
  });

  it.each([
    [{ rating: 0, comment: 'x' }, 'Choose 1 to 5 stars'],
    [{ rating: 4.5, comment: 'x' }, 'Choose 1 to 5 stars'],
    [{ rating: 5, comment: '  ' }, 'Write the review'],
    [{ rating: 5, comment: 'x'.repeat(1001) }, 'A review holds up to 1000 characters'],
  ])('refuses %j', async (input, message) => {
    const { ctx } = await shopper();
    await expect(send(ctx, input)).rejects.toThrow(message);
  });

  it('needs the shopper signed in', () => {
    expect(() => send({ user: null } as unknown as GraphQLContext, { rating: 5, comment: 'Good' })).toThrow('Not authenticated');
  });

  it('can be copied in by an operator, with where it was said, and corrected later', async () => {
    const added = await storeAdminFeedbackService.save(null, { name: 'Neha S.', rating: 5, comment: 'Lovely bandana', source: 'INSTAGRAM' });
    expect(added).toMatchObject({ name: 'Neha S.', status: 'APPROVED', by_shopper: false });
    await storeAdminFeedbackService.save(added.id, { name: 'Neha S.', rating: 4, comment: 'Lovely bandana!', source: 'INSTAGRAM' });
    expect(await storeHomeReviews()).toEqual([expect.objectContaining({ reviewer: 'Neha S.', rating: 4, comment: 'Lovely bandana!', source: 'INSTAGRAM' })]);
    await storeAdminFeedbackService.setStatus(added.id, 'REJECTED');
    expect(await storeHomeReviews()).toEqual([]);
    await storeAdminFeedbackService.remove(added.id);
    expect(await storeAdminFeedbackService.list()).toEqual([]);
    await expect(storeAdminFeedbackService.setStatus(added.id, 'APPROVED')).rejects.toThrow('Review not found');
  });

  it("never lets an operator write as a shopper, or change a shopper's words", async () => {
    const words = { name: 'Neha', rating: 5, comment: 'Great' };
    await expect(storeAdminFeedbackService.save(null, { ...words, source: 'STORE' })).rejects.toThrow('Choose where the review came from');
    await expect(storeAdminFeedbackService.save(null, { ...words, source: 'TELEPATHY' })).rejects.toThrow('Choose where the review came from');
    await expect(storeAdminFeedbackService.save(null, { ...words, name: ' ', source: 'EMAIL' })).rejects.toThrow('Enter who said it');
    await expect(storeAdminFeedbackService.save(null, { ...words, name: 'x'.repeat(61), source: 'EMAIL' })).rejects.toThrow('A name holds up to 60 characters');
    const { ctx } = await shopper();
    await send(ctx, { rating: 2, comment: 'Late' });
    const [theirs] = await storeAdminFeedbackService.list();
    await expect(storeAdminFeedbackService.save(theirs.id, { ...words, source: 'EMAIL' })).rejects.toThrow('That review cannot be edited: it is gone, or a shopper wrote it');
  });

  it('lists the waiting ones first', async () => {
    const { ctx } = await shopper();
    await send(ctx, { rating: 5, comment: 'First in time' });
    await storeAdminFeedbackService.save(null, { name: 'Later', rating: 5, comment: 'Added after', source: 'EMAIL' });
    expect((await storeAdminFeedbackService.list()).map((item) => item.status)).toEqual(['PENDING', 'APPROVED']);
  });

  it('never shows a sample on the production store', async () => {
    await storeAdminFeedbackService.save(null, { name: 'Sample shopper', rating: 5, comment: 'Made up', source: 'SAMPLE' });
    expect(await storeHomeReviews()).toEqual([]);
    isTest.mockResolvedValue(true);
    expect(await storeHomeReviews()).toEqual([expect.objectContaining({ source: 'SAMPLE' })]);
  });
});
