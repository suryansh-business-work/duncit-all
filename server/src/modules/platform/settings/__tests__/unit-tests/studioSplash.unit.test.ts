/**
 * A studio app's boot splash (Admin > Branding): read by anybody (it is drawn
 * before sign-in), replaced only by platform admins, kept per app, and refused
 * when it is not a studio app's, not https or not an image or a video.
 */
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import type { GraphQLContext } from '@context';
import { BrandingModel } from '../../settings.model';
import { settingsResolvers } from '../../settings.resolver';

const NONE = { splash_url: '', splash_type: 'IMAGE', splash_fold_url: '', splash_fold_type: 'IMAGE' };
const SET = {
  splash_url: 'https://cdn.duncit.com/host.jpg',
  splash_type: 'IMAGE',
  splash_fold_url: 'https://cdn.duncit.com/host-fold.mp4',
  splash_fold_type: 'VIDEO',
};

const as = (...roles: string[]) => ({ user: { id: 'u1', roles } }) as unknown as GraphQLContext;
const stored = (doc: object | null) =>
  jest.spyOn(BrandingModel, 'findOne').mockReturnValue({ lean: async () => doc } as never);
const read = (app: string) => settingsResolvers.Query.studioSplash({}, { app } as never);
const save = (app: string, input: object, ctx = as('SUPER_ADMIN')) =>
  settingsResolvers.Mutation.updateStudioSplash({}, { app, input } as never, ctx);

afterEach(() => {
  jest.restoreAllMocks();
});

describe('studio boot splash', () => {
  it.each([
    ['no branding yet', null],
    ['branding from before the field', {}],
    ['another app’s only', { studio_splashes: { VENUE: SET } }],
    ['an entry with nothing in it', { studio_splashes: { HOST: {} } }],
  ])('reads as blank images with %s', async (_case, doc) => {
    stored(doc);
    await expect(read('HOST')).resolves.toEqual({ app: 'HOST', ...NONE });
  });

  it('reads this app’s own', async () => {
    stored({ studio_splashes: { HOST: SET } });
    await expect(read('HOST')).resolves.toEqual({ app: 'HOST', ...SET });
  });

  it('saves only this app’s entry, with the addresses trimmed', async () => {
    const update = jest.spyOn(BrandingModel, 'updateOne').mockResolvedValue({} as never);
    const input = { ...SET, splash_url: ` ${SET.splash_url} ` };
    await expect(save('HOST', input)).resolves.toEqual({ app: 'HOST', ...SET });
    expect(update).toHaveBeenCalledWith(
      { singleton_key: 'branding' },
      { $set: { 'studio_splashes.HOST': SET } },
      { upsert: true },
    );
  });

  it('puts an app back to its own mark with blank addresses', async () => {
    jest.spyOn(BrandingModel, 'updateOne').mockResolvedValue({} as never);
    await expect(save('GIG', NONE)).resolves.toEqual({ app: 'GIG', ...NONE });
  });

  it.each([
    ['an insecure phone address', { splash_url: 'http://a.test/x.jpg' }, 'A splash image or video must be an https:// address'],
    ['an insecure fold address', { splash_fold_url: 'ftp://a.test/x.jpg' }, 'A splash image or video must be an https:// address'],
    ['a phone type that is neither', { splash_type: 'GIF' }, 'A splash is an IMAGE or a VIDEO'],
    ['a fold type that is neither', { splash_fold_type: '' }, 'A splash is an IMAGE or a VIDEO'],
  ])('refuses %s, saving nothing', async (_case, change, message) => {
    const update = jest.spyOn(BrandingModel, 'updateOne').mockResolvedValue({} as never);
    await expect(save('HOST', { ...SET, ...change })).rejects.toMatchObject({
      message,
      extensions: { code: 'BAD_USER_INPUT' },
    });
    expect(update).not.toHaveBeenCalled();
  });

  it('refuses an app that is no studio, and anybody who is not a platform admin', async () => {
    const update = jest.spyOn(BrandingModel, 'updateOne').mockResolvedValue({} as never);
    await expect(save('DUNCIT', SET)).rejects.toMatchObject({ extensions: { code: 'BAD_USER_INPUT' } });
    await expect(read('CRM')).rejects.toMatchObject({ extensions: { code: 'BAD_USER_INPUT' } });
    await expect(save('HOST', SET, as('HOST'))).rejects.toThrow();
    await expect(save('HOST', SET, { user: null } as unknown as GraphQLContext)).rejects.toThrow();
    expect(update).not.toHaveBeenCalled();
  });
});
