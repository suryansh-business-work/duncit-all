import { afterEach, describe, expect, it, jest } from '@jest/globals';
import type { GraphQLContext } from '@context';
import { BrandingModel } from '../../settings.model';
import { settingsResolvers } from '../../settings.resolver';

const OFF = {
  login_background_image_enabled: false,
  login_background_image_url: '',
  login_background_video_enabled: false,
  login_background_video_url: '',
};
const ON = { ...OFF, login_background_video_enabled: true, login_background_video_url: 'https://cdn.duncit.com/host.mp4' };

const as = (...roles: string[]) => ({ user: { id: 'u1', roles } }) as unknown as GraphQLContext;
const stored = (doc: object | null) =>
  jest.spyOn(BrandingModel, 'findOne').mockReturnValue({ lean: async () => doc } as never);
const read = (app: string) => settingsResolvers.Query.studioLoginBackground({}, { app } as never);
const save = (app: string, input: object, ctx = as('SUPER_ADMIN')) =>
  settingsResolvers.Mutation.updateStudioLoginBackground({}, { app, input } as never, ctx);

afterEach(() => {
  jest.restoreAllMocks();
});

describe('studio login background', () => {
  it.each([
    ['no branding yet', null],
    ['branding from before the field', {}],
    ['another app’s only', { studio_login_backgrounds: { VENUE: ON } }],
    ['an entry with nothing in it', { studio_login_backgrounds: { HOST: {} } }],
  ])('reads as off and blank with %s', async (_case, doc) => {
    stored(doc);
    await expect(read('HOST')).resolves.toEqual({ app: 'HOST', ...OFF });
  });

  it('reads this app’s own', async () => {
    stored({ studio_login_backgrounds: { HOST: ON } });
    await expect(read('HOST')).resolves.toEqual({ app: 'HOST', ...ON });
  });

  it('saves only this app’s entry, trimmed', async () => {
    const update = jest.spyOn(BrandingModel, 'updateOne').mockResolvedValue({} as never);
    const input = { ...ON, login_background_video_url: ' https://cdn.duncit.com/host.mp4 ' };
    await expect(save('HOST', input)).resolves.toEqual({ app: 'HOST', ...ON });
    expect(update).toHaveBeenCalledWith(
      { singleton_key: 'branding' },
      { $set: { 'studio_login_backgrounds.HOST': ON } },
      { upsert: true },
    );
  });

  it('refuses an address that is not https, an app that is no studio, and a non-admin, saving nothing', async () => {
    const update = jest.spyOn(BrandingModel, 'updateOne').mockResolvedValue({} as never);
    await expect(save('HOST', { ...ON, login_background_video_url: 'http://a.test/v.mp4' })).rejects.toThrow('must be an https:// address');
    await expect(save('DUNCIT', ON)).rejects.toMatchObject({ extensions: { code: 'BAD_USER_INPUT' } });
    await expect(save('HOST', ON, as('HOST'))).rejects.toThrow();
    await expect(read('CRM')).rejects.toMatchObject({ extensions: { code: 'BAD_USER_INPUT' } });
    expect(update).not.toHaveBeenCalled();
  });
});
