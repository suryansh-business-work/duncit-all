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
const other = { user: { id: new Types.ObjectId().toHexString(), roles: [] } } as unknown as GraphQLContext;
const TOKEN = 'guest-cart-token-000000000001';
const PHOTO = 'https://img.duncit.com/pug.jpg';
const { Query, Mutation } = storeResolvers;

const breed = (name: string, over: Record<string, unknown> = {}) => storeAdminBreedsService.save(null, { name, image_url: PHOTO, ...over });
const vote = (ctx: GraphQLContext, breed_id: string, voted = true) => Mutation.storeVoteBreed(undefined, { breed_id, voted }, ctx);
const nameIt = (ctx: GraphQLContext, name: string, pet = 'DOG') => Mutation.storeNameBreed(undefined, { name, pet }, ctx);
const operatorNames = () => storeAdminResolvers.Query.storeAdminNamedBreeds(undefined, {}, operator);

describe('voting for a breed', () => {
  it('counts each shopper once, however often they tap', async () => {
    const pug = await breed('Pug');
    expect(await vote(account, pug.id)).toMatchObject({ votes: 1 });
    expect(await vote(account, pug.id)).toMatchObject({ votes: 1 });
    expect(await vote(other, pug.id)).toMatchObject({ votes: 2 });
    expect(await Query.storeMyBreeds(undefined, {}, account)).toEqual([pug.id]);
  });

  it('counts two taps at the same moment once', async () => {
    await StoreBreedVoteModel.init();
    const pug = await breed('Pug');
    await Promise.all([vote(account, pug.id), vote(account, pug.id), vote(account, pug.id)]);
    expect((await StoreBreedModel.findById(pug.id).lean())?.votes).toBe(1);
  });

  it('takes a vote back once, and never below zero', async () => {
    const pug = await breed('Pug');
    await vote(account, pug.id);
    expect(await vote(account, pug.id, false)).toMatchObject({ votes: 0 });
    expect(await vote(account, pug.id, false)).toMatchObject({ votes: 0 });
  });

  it('needs a signed-in shopper, cart token or not', async () => {
    const pug = await breed('Pug');
    await expect((async () => Mutation.storeVoteBreed(undefined, { cart_token: TOKEN, breed_id: pug.id, voted: true }, guest))()).rejects.toMatchObject({ extensions: { code: 'UNAUTHENTICATED' } });
    expect(await Query.storeMyBreeds(undefined, { cart_token: TOKEN }, guest)).toEqual([]);
    expect((await StoreBreedModel.findById(pug.id).lean())?.votes).toBe(0);
  });

  it('refuses a breed that is off the list', async () => {
    const pug = await breed('Pug', { is_active: false });
    await expect(vote(account, pug.id)).rejects.toMatchObject({ extensions: { code: 'NOT_FOUND' } });
  });

  it('passes on a failure that is not a repeated vote', async () => {
    const pug = await breed('Pug');
    const broken = jest.spyOn(StoreBreedVoteModel, 'create').mockRejectedValueOnce(new Error('database went away') as never);
    await expect(vote(account, pug.id)).rejects.toThrow('database went away');
    broken.mockRestore();
    expect((await StoreBreedModel.findById(pug.id).lean())?.votes).toBe(0);
  });

  it('answers with the breed as it was when it is deleted mid-vote', async () => {
    const pug = await breed('Pug');
    const gone = jest.spyOn(StoreBreedModel, 'findByIdAndUpdate').mockReturnValueOnce({ lean: () => Promise.resolve(null) } as never);
    expect(await vote(account, pug.id)).toMatchObject({ id: pug.id, votes: 0 });
    gone.mockRestore();
  });

  it('carries votes from before sign-in was asked for to the account, counting one they both had once', async () => {
    const [pug, boxer] = [await breed('Pug'), await breed('Boxer')];
    await vote(account, pug.id);
    await StoreBreedVoteModel.create([pug, boxer].map((b) => ({ breed_id: b.id, owner_key: `g:${TOKEN}` })));
    await StoreBreedModel.updateMany({}, { $inc: { votes: 1 } });
    await Mutation.storeMergeGuest(undefined, { cart_token: TOKEN }, account);
    const counts = await StoreBreedModel.find({}).sort({ sort_order: 1 }).lean();
    expect(counts.map((b) => b.votes)).toEqual([1, 1]);
    expect(await Query.storeMyBreeds(undefined, {}, account)).toEqual(expect.arrayContaining([pug.id, boxer.id]));
  });
});

describe('“Other”: a breed that is not on the list', () => {
  it('keeps what was typed for the operator, once for each shopper, most asked for first', async () => {
    expect(await nameIt(account, '  Kombai   dog ')).toEqual({ name: 'Kombai dog', breed: null });
    await nameIt(account, 'kombai dog');
    await nameIt(account, 'Gaddi');
    await nameIt(other, 'KOMBAI DOG');
    await nameIt(other, 'Kombai dog', 'CAT');
    expect(await operatorNames()).toEqual([
      { name: 'Kombai dog', pet: 'DOG', count: 2 },
      { name: 'Gaddi', pet: 'DOG', count: 1 },
      { name: 'Kombai dog', pet: 'CAT', count: 1 },
    ]);
  });

  it('votes for the breed when it was on the list after all', async () => {
    const pug = await breed('Pug');
    expect(await nameIt(account, 'pug')).toMatchObject({ name: 'pug', breed: { id: pug.id, votes: 1 } });
    expect(await operatorNames()).toEqual([]);
  });

  it('turns every name into a vote once the operator lists the breed, never two from one shopper', async () => {
    await nameIt(account, 'Kombai');
    await nameIt(other, 'Kombai');
    const added = await breed('Kombai');
    expect(added.votes).toBe(2);
    expect(await Query.storeMyBreeds(undefined, {}, account)).toEqual([added.id]);
    expect(await operatorNames()).toEqual([]);
    // Off the list it can be named again; back on it, the vote they already have stands.
    await storeAdminBreedsService.save(added.id, { name: 'Kombai', image_url: PHOTO, is_active: false });
    await nameIt(account, 'Kombai');
    expect(await storeAdminBreedsService.save(added.id, { name: 'Kombai', image_url: PHOTO })).toMatchObject({ votes: 2 });
  });

  it('answers with the breed as saved when it is deleted while its names are counted', async () => {
    await nameIt(account, 'Kombai');
    const gone = jest.spyOn(StoreBreedModel, 'findByIdAndUpdate').mockReturnValueOnce({ lean: () => Promise.resolve(null) } as never);
    expect(await breed('Kombai')).toMatchObject({ name: 'Kombai', votes: 0 });
    gone.mockRestore();
  });

  it('needs sign-in, words in the name, and stops at twenty from one account', async () => {
    await expect(nameIt(guest, 'Kombai')).rejects.toMatchObject({ extensions: { code: 'UNAUTHENTICATED' } });
    await expect(nameIt(account, '  ')).rejects.toThrow('Give the breed a name');
    await expect(nameIt(account, '!!')).rejects.toThrow('Use letters in the name');
    for (let i = 0; i < 20; i += 1) await nameIt(account, `Breed ${i}`);
    await expect(nameIt(account, 'One more')).rejects.toThrow('You have named enough breeds');
    expect(await nameIt(account, 'Breed 3')).toMatchObject({ name: 'Breed 3' });
  });

  it('lets an operator, and nobody else, drop a name that is no breed', async () => {
    await nameIt(account, 'my cousin');
    expect(() => storeAdminResolvers.Mutation.storeDismissNamedBreed(undefined, { name: 'my cousin', pet: 'DOG' }, account)).toThrow();
    expect(await storeAdminResolvers.Mutation.storeDismissNamedBreed(undefined, { name: 'my cousin', pet: 'DOG' }, operator)).toBe(true);
    expect(await operatorNames()).toEqual([]);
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
    await vote(account, pug.id);
    await expect(breed('pug')).rejects.toThrow('pug is already on the list');
    const input = { name: 'Pug', image_url: PHOTO, votes: 900 };
    expect(await storeAdminResolvers.Mutation.storeSaveBreed(undefined, { id: pug.id, input }, operator)).toMatchObject({ id: pug.id, votes: 1 });
    await expect(storeAdminBreedsService.save(new Types.ObjectId().toHexString(), { name: 'Lost', image_url: PHOTO })).rejects.toMatchObject({ extensions: { code: 'NOT_FOUND' } });
  });

  it('deletes a breed with its votes, for operators only', async () => {
    const pug = await breed('Pug');
    await vote(account, pug.id);
    expect(() => storeAdminResolvers.Mutation.storeDeleteBreed(undefined, { id: pug.id }, account)).toThrow();
    await storeAdminResolvers.Mutation.storeDeleteBreed(undefined, { id: pug.id }, operator);
    expect(await storeAdminResolvers.Query.storeAdminBreeds(undefined, {}, operator)).toEqual([]);
    expect(await StoreBreedVoteModel.countDocuments()).toBe(0);
  });
});
