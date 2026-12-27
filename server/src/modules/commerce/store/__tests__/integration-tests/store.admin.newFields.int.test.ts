import { Types } from 'mongoose';
import type { GraphQLContext } from '@context';
import { ProductReviewModel } from '@modules/venues/productReview/productReview.model';
import { storeAdminResolvers } from '../../store.admin.resolver';
import { storeResolvers } from '../../store.resolver';
import { StoreProductModel } from '../../storeProduct.model';

/** The operator's banners, blog and reviews, through the fields the console and the MCP tools call. */

type Field = (parent: unknown, args: Record<string, unknown>, ctx: GraphQLContext) => Promise<any>;
const operator = { user: { id: new Types.ObjectId().toHexString(), roles: ['ECOMM_STORE_MANAGER'] } } as unknown as GraphQLContext;
const read = (name: keyof typeof storeAdminResolvers.Query, args = {}) => (storeAdminResolvers.Query[name] as Field)(undefined, args, operator);
const write = (name: keyof typeof storeAdminResolvers.Mutation, args = {}) => (storeAdminResolvers.Mutation[name] as Field)(undefined, args, operator);

it('banners: add, list by kind, order and remove; a live one reaches the storefront', async () => {
  const one = await write('storeSaveBanner', { input: { kind: 'STRIP', name: 'One', text: 'One', is_active: true } });
  const two = await write('storeSaveBanner', { input: { kind: 'STRIP', name: 'Two', text: 'Two' } });
  await write('storeReorderBanners', { ids: [two.id, one.id] });
  expect((await read('storeAdminBanners', { kind: 'STRIP' })).map((b: { name: string }) => b.name)).toEqual(['Two', 'One']);
  expect((await storeResolvers.Query.storeBanners()).map((b) => b.name)).toEqual(['One']);
  await write('storeDeleteBanner', { id: one.id });
  expect(await storeResolvers.Query.storeBanners()).toEqual([]);
});

it('blog: add, order and remove', async () => {
  const one = await write('storeSaveBlogPost', { input: { title: 'One' } });
  const two = await write('storeSaveBlogPost', { input: { title: 'Two' } });
  await write('storeReorderBlogPosts', { ids: [two.id, one.id] });
  expect((await read('storeAdminBlogPosts')).map((post: { title: string }) => post.title)).toEqual(['Two', 'One']);
  await write('storeDeleteBlogPost', { id: two.id });
  expect(await read('storeAdminBlogPosts')).toHaveLength(1);
});

it('reviews: approve one of a product, and add, hide and delete one of the store', async () => {
  const product = await StoreProductModel.create({ product_name: 'Bowl', sku: 'BOWL', unit_cost: 99, status: 'PUBLISHED', store: { slug: 'bowl' } });
  const review = await ProductReviewModel.create({ product_id: product._id, user_id: new Types.ObjectId(), rating: 5, status: 'PENDING' });
  await write('storeSetReviewStatus', { id: String(review._id), status: 'APPROVED' });
  expect((await ProductReviewModel.findById(review._id).lean())?.status).toBe('APPROVED');

  const added = await write('storeSaveFeedback', { input: { name: 'Neha', rating: 5, comment: 'Lovely', source: 'EMAIL' } });
  await write('storeSetFeedbackStatus', { id: added.id, status: 'REJECTED' });
  expect(await read('storeAdminFeedback', { status: 'REJECTED' })).toHaveLength(1);
  await write('storeDeleteFeedback', { id: added.id });
  expect(await read('storeAdminFeedback')).toEqual([]);
});
