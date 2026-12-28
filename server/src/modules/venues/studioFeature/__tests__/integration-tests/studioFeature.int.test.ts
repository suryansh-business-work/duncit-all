/** The options a venue owner switched off, kept on their account. */
import { Types } from 'mongoose';
import type { GraphQLContext } from '@context';
import { UserModel } from '@modules/access/user/user.model';
import { studioFeatureResolvers } from '../../studioFeature.resolver';

const { Query, Mutation } = studioFeatureResolvers;

const seedOwner = async (email: string) => {
  const user = await UserModel.create({
    auth: { email, password_hash: 'x' },
    profile: { first_name: 'Asha', last_name: 'Rao' },
  });
  const id = String(user._id);
  return { id, ctx: { user: { id, roles: ['VENUE_OWNER'] } } as unknown as GraphQLContext };
};
const set = (ctx: GraphQLContext, option_key: string, shown: boolean) => Mutation.setMyVenueOption({}, { option_key, shown }, ctx);
const read = (ctx: GraphQLContext) => Query.myHiddenVenueOptions({}, {}, ctx);

describe('Choose features', () => {
  it('starts with everything showing, and remembers what is switched off and on again', async () => {
    const { ctx } = await seedOwner('features-a@duncit.test');
    expect(await read(ctx)).toEqual([]);
    expect(await set(ctx, 'food-menu', false)).toEqual(['food-menu']);
    expect(await set(ctx, 'banners', false)).toEqual(['food-menu', 'banners']);
    expect(await set(ctx, 'food-menu', true)).toEqual(['banners']);
    expect(await read(ctx)).toEqual(['banners']);
  });

  it('changes nothing when the same switch is sent twice, and keeps two switched at once', async () => {
    const { ctx } = await seedOwner('features-b@duncit.test');
    await set(ctx, 'nearby', false);
    expect(await set(ctx, 'nearby', false)).toEqual(['nearby']);
    await Promise.all([set(ctx, 'banners', false), set(ctx, 'rented-items', false)]);
    expect((await read(ctx)).toSorted((a, b) => a.localeCompare(b))).toEqual(['banners', 'nearby', 'rented-items']);
    expect(await set(ctx, 'smart-pos', true)).toHaveLength(3);
  });

  it.each(['withdrawal', 'dashboard', 'slot-requests', 'features', 'nope', ''])('refuses to hide "%s"', async (key) => {
    const { ctx } = await seedOwner(`features-${key || 'blank'}@duncit.test`);
    await expect(set(ctx, key, false)).rejects.toMatchObject({ extensions: { code: 'BAD_USER_INPUT', field: 'option_key' } });
    expect(await read(ctx)).toEqual([]);
  });

  it('is each owner’s own', async () => {
    const one = await seedOwner('features-c@duncit.test');
    const two = await seedOwner('features-d@duncit.test');
    await set(one.ctx, 'banners', false);
    expect(await read(two.ctx)).toEqual([]);
  });

  it('leaves out an option retired since it was hidden, and reads a missing account as nothing hidden', async () => {
    const { id, ctx } = await seedOwner('features-e@duncit.test');
    await UserModel.updateOne({ _id: id }, { $set: { 'partner_studio.hidden_venue_options': ['old-page', 'banners'] } });
    expect(await read(ctx)).toEqual(['banners']);
    const gone = { user: { id: String(new Types.ObjectId()), roles: ['VENUE_OWNER'] } } as unknown as GraphQLContext;
    expect(await read(gone)).toEqual([]);
  });
});
