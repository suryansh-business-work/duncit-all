import { Types } from 'mongoose';
import type { GraphQLContext } from '@context';
import { storeAdminResolvers } from '../../store.admin.resolver';
import { storeAdminBreedsService } from '../../store.breeds.service';
import { storeResolvers } from '../../store.resolver';
import { storeStorefrontService } from '../../store.storefront.service';
import { StoreBreedModel, StoreBreedVoteModel } from '../../storeBreed.model';
import { StoreHomeSectionModel } from '../../storeMerch.model';

/** The breed page: every count is a real shopper, and each shopper counts once for a breed. */

const guest = { user: null } as unknown as GraphQLContext;
const accountId = new Types.ObjectId().toHexString();
const account = { user: { id: accountId, roles: [] } } as unknown as GraphQLContext;
const operator = { user: { id: accountId, roles: ['ECOMM_STORE_MANAGER'] } } as unknown as GraphQLContext;
const [ONE, TWO] = ['guest-cart-token-000000000001', 'guest-cart-token-000000000002'];
const PHOTO = 'https://img.duncit.com/pug.jpg';
const { Query, Mutation } = storeResolvers;

const breed = (name: string, over: Record<string, unknown> = {}) => storeAdminBreedsService.save(null, { name, image_url: PHOTO, ...over });
const vote = (ctx: GraphQLContext, cart_token: string, breed_id: string, voted = true) => Mutation.storeVoteBreed(undefined, { cart_token, breed_id, voted }, ctx);

describe('voting for a breed', () => {
  it('counts each shopper once, however often they tap', async () => {
    const pug = await breed('Pug');
    expect(await vote(guest, ONE, pug.id)).toMatchObject({ votes: 1 });
    expect(await vote(guest, ONE, pug.id)).toMatchObject({ votes: 1 });
    expect(await vote(guest, TWO, pug.id)).toMatchObject({ votes: 2 });
    expect(await Query.storeMyBreeds(undefined, { cart_token: ONE }, guest)).toEqual([pug.id]);
  });

  it('counts two taps at the same moment once', async () => {
    await StoreBreedVoteModel.init();
    const pug = await breed('Pug');
    await Promise.all([vote(guest, ONE, pug.id), vote(guest, ONE, pug.id), vote(guest, ONE, pug.id)]);
    expect((await StoreBreedModel.findById(pug.id).lean())?.votes).toBe(1);
  });

  it('takes a vote back once, and never below zero', async () => {
    const pug = await breed('Pug');
    await vote(guest, ONE, pug.id);
    expect(await vote(guest, ONE, pug.id, false)).toMatchObject({ votes: 0 });
    expect(await vote(guest, ONE, pug.id, false)).toMatchObject({ votes: 0 });
  });

  it('refuses a breed that is off the list, and a shopper with no token', async () => {
    const pug = await breed('Pug', { is_active: false });
    await expect(vote(guest, ONE, pug.id)).rejects.toMatchObject({ extensions: { code: 'NOT_FOUND' } });
    await expect(vote(guest, 'x', pug.id)).rejects.toThrow('Your cart session has expired');
  });

  it('passes on a failure that is not a repeated vote', async () => {
    const pug = await breed('Pug');
    const broken = jest.spyOn(StoreBreedVoteModel, 'create').mockRejectedValueOnce(new Error('database went away') as never);
    await expect(vote(guest, ONE, pug.id)).rejects.toThrow('database went away');
    broken.mockRestore();
    expect((await StoreBreedModel.findById(pug.id).lean())?.votes).toBe(0);
  });

  it('answers with the breed as it was when it is deleted mid-vote', async () => {
    const pug = await breed('Pug');
    const gone = jest.spyOn(StoreBreedModel, 'findByIdAndUpdate').mockReturnValueOnce({ lean: () => Promise.resolve(null) } as never);
    expect(await vote(guest, ONE, pug.id)).toMatchObject({ id: pug.id, votes: 0 });
    gone.mockRestore();
  });

  it('carries a guest’s votes to their account, counting one they both had once', async () => {
    const [pug, boxer] = [await breed('Pug'), await breed('Boxer')];
    await vote(account, '', pug.id);
    await vote(guest, ONE, pug.id);
    await vote(guest, ONE, boxer.id);
    await Mutation.storeMergeGuest(undefined, { cart_token: ONE }, account);
    const counts = await StoreBreedModel.find({}).sort({ sort_order: 1 }).lean();
    expect(counts.map((b) => b.votes)).toEqual([1, 1]);
    expect(await Query.storeMyBreeds(undefined, {}, account)).toEqual(expect.arrayContaining([pug.id, boxer.id]));
    expect(await Query.storeMyBreeds(undefined, { cart_token: ONE }, guest)).toEqual([]);
  });
});

describe('the list of breeds', () => {
  it('shows the live ones in the operator’s order, on the page and in a section', async () => {
    const [pug, , siamese] = [await breed('Pug'), await breed('Hidden', { is_active: false }), await breed('Siamese', { pet: 'CAT' })];
    await storeAdminResolvers.Mutation.storeReorderBreeds(undefined, { ids: [siamese.id, pug.id] }, operator);
    expect((await Query.storeBreeds()).map((b) => [b.name, b.pet])).toEqual([['Siamese', 'CAT'], ['Pug', 'DOG']]);
    await StoreHomeSectionModel.create({ page: 'HOME', kind: 'BREEDS', product_limit: 1 });
    expect((await storeStorefrontService.home())[0].breeds.map((b) => b.name)).toEqual(['Siamese']);
  });

  it.each([
    [{ name: ' ' }, 'Give the breed a name'],
    [{ name: 'x'.repeat(61) }, 'name is too long: 60 characters at most'],
    [{ name: 'Pug', image_url: '' }, 'Add a photo of the breed'],
    [{ name: '!!!', image_url: PHOTO }, 'Use letters in the name'],
  ])('refuses %j', async (input, message) => {
    await expect(storeAdminBreedsService.save(null, input)).rejects.toThrow(message);
  });

  it('edits a breed without touching its votes, and refuses a second of the same name', async () => {
    const pug = await breed('Pug');
    await vote(guest, ONE, pug.id);
    await expect(breed('pug')).rejects.toThrow('pug is already on the list');
    const input = { name: 'Pug', image_url: PHOTO, votes: 900 };
    expect(await storeAdminResolvers.Mutation.storeSaveBreed(undefined, { id: pug.id, input }, operator)).toMatchObject({ id: pug.id, votes: 1 });
    await expect(storeAdminBreedsService.save(new Types.ObjectId().toHexString(), { name: 'Lost', image_url: PHOTO })).rejects.toMatchObject({ extensions: { code: 'NOT_FOUND' } });
  });

  it('deletes a breed with its votes, for operators only', async () => {
    const pug = await breed('Pug');
    await vote(guest, ONE, pug.id);
    expect(() => storeAdminResolvers.Mutation.storeDeleteBreed(undefined, { id: pug.id }, account)).toThrow();
    await storeAdminResolvers.Mutation.storeDeleteBreed(undefined, { id: pug.id }, operator);
    expect(await storeAdminResolvers.Query.storeAdminBreeds(undefined, {}, operator)).toEqual([]);
    expect(await StoreBreedVoteModel.countDocuments()).toBe(0);
  });
});
