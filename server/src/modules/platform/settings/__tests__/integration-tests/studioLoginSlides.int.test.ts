/**
 * A studio app's login slider (Admin > Login Pages): read by anybody (the
 * login screen asks before sign-in), replaced only by platform admins, kept per
 * app, cleaned on the way in and refused when it is not a studio app's or not
 * safe to draw.
 */
import type { GraphQLContext } from '@context';
import { GraphQLError } from 'graphql';

import { settingsResolvers } from '../../settings.resolver';
import { BrandingModel } from '../../settings.model';
import { MEMBER_INTRO_SLIDES_MAX, STUDIO_LOGIN_SLIDES_MAX } from '../../studioLoginSlides';

const ctxAs = (...roles: string[]) => ({ user: { id: 'admin-1', roles } }) as unknown as GraphQLContext;
const anonymous = { user: null } as unknown as GraphQLContext;
const admin = ctxAs('SUPER_ADMIN');

const read = (app: string) => settingsResolvers.Query.studioLoginSlides({}, { app } as never);
const save = (app: string, image_urls: string[], ctx: GraphQLContext = admin) =>
  settingsResolvers.Mutation.updateStudioLoginSlides({}, { app, image_urls } as never, ctx);

async function rejection(run: () => Promise<unknown>): Promise<GraphQLError> {
  try {
    await run();
  } catch (error) {
    expect(error).toBeInstanceOf(GraphQLError);
    return error as GraphQLError;
  }
  throw new Error('expected a rejection');
}

describe('Member intro slides', () => {
  const intro = () => settingsResolvers.Query.memberIntroSlides();
  const put = (image_urls: string[], ctx: GraphQLContext = admin) =>
    settingsResolvers.Mutation.updateMemberIntroSlides({}, { image_urls }, ctx);

  beforeEach(async () => {
    await BrandingModel.deleteMany({});
  });

  it('answers an empty list before anything is saved', async () => {
    await expect(intro()).resolves.toEqual([]);
  });

  it('keeps the pictures in slide order, trimmed, without blanks or repeats', async () => {
    await put([' https://cdn.duncit.com/1.jpg ', '', 'https://cdn.duncit.com/2.jpg', 'https://cdn.duncit.com/1.jpg']);
    await expect(intro()).resolves.toEqual(['https://cdn.duncit.com/1.jpg', 'https://cdn.duncit.com/2.jpg']);
    await put([]);
    await expect(intro()).resolves.toEqual([]);
  });

  it('refuses more pictures than there are slides, and an insecure one', async () => {
    const many = Array.from({ length: MEMBER_INTRO_SLIDES_MAX + 1 }, (_v, i) => `https://cdn.duncit.com/${i}.jpg`);
    expect((await rejection(() => put(many))).message).toBe('The intro takes at most 3 pictures');
    expect((await rejection(() => put(['http://cdn.duncit.com/1.jpg']))).extensions.code).toBe('BAD_USER_INPUT');
  });

  it('lets only a platform admin replace them', async () => {
    await rejection(() => put(['https://cdn.duncit.com/1.jpg'], ctxAs('USER')));
    await rejection(() => put(['https://cdn.duncit.com/1.jpg'], anonymous));
    await expect(intro()).resolves.toEqual([]);
  });
});

describe('Studio login slides', () => {
  beforeEach(async () => {
    await BrandingModel.deleteMany({});
  });

  it('answers an empty list before anything is saved, even with no Branding document', async () => {
    await expect(read('VENUE')).resolves.toEqual({ app: 'VENUE', image_urls: [] });
  });

  it('saves pictures in the order given and reads them back for anybody', async () => {
    const urls = ['https://cdn.duncit.com/a.jpg', 'https://cdn.duncit.com/b.jpg'];
    await expect(save('VENUE', urls)).resolves.toEqual({ app: 'VENUE', image_urls: urls });
    await expect(read('VENUE')).resolves.toEqual({ app: 'VENUE', image_urls: urls });
  });

  it('keeps each app apart and leaves the rest of Branding alone', async () => {
    await BrandingModel.create({ singleton_key: 'branding', login_background_image_url: 'https://cdn.duncit.com/member.jpg' });
    await save('HOST', ['https://cdn.duncit.com/host.jpg']);
    await save('CLUB', ['https://cdn.duncit.com/club.jpg']);
    await expect(read('HOST')).resolves.toEqual({ app: 'HOST', image_urls: ['https://cdn.duncit.com/host.jpg'] });
    await expect(read('CLUB')).resolves.toEqual({ app: 'CLUB', image_urls: ['https://cdn.duncit.com/club.jpg'] });
    await expect(read('BRAND')).resolves.toEqual({ app: 'BRAND', image_urls: [] });
    const doc = await BrandingModel.findOne({ singleton_key: 'branding' }).lean();
    expect(doc?.login_background_image_url).toBe('https://cdn.duncit.com/member.jpg');
  });

  it('trims, drops blanks and repeats before storing', async () => {
    const saved = await save('GIG', ['  https://cdn.duncit.com/a.jpg ', '', 'https://cdn.duncit.com/a.jpg', 'https://cdn.duncit.com/b.jpg']);
    expect(saved.image_urls).toEqual(['https://cdn.duncit.com/a.jpg', 'https://cdn.duncit.com/b.jpg']);
  });

  it('an empty list puts back the app\'s own pictures', async () => {
    await save('BRAND', ['https://cdn.duncit.com/a.jpg']);
    await expect(save('BRAND', [])).resolves.toEqual({ app: 'BRAND', image_urls: [] });
    await expect(read('BRAND')).resolves.toEqual({ app: 'BRAND', image_urls: [] });
  });

  it(`accepts ${STUDIO_LOGIN_SLIDES_MAX} pictures and refuses one more`, async () => {
    const urls = Array.from({ length: STUDIO_LOGIN_SLIDES_MAX + 1 }, (_, i) => `https://cdn.duncit.com/${i}.jpg`);
    await expect(save('VENUE', urls.slice(0, STUDIO_LOGIN_SLIDES_MAX))).resolves.toHaveProperty('image_urls', urls.slice(0, STUDIO_LOGIN_SLIDES_MAX));
    const error = await rejection(() => save('VENUE', urls));
    expect(error.extensions.code).toBe('BAD_USER_INPUT');
    expect(error.message).toContain(String(STUDIO_LOGIN_SLIDES_MAX));
    await expect(read('VENUE')).resolves.toHaveProperty('image_urls', urls.slice(0, STUDIO_LOGIN_SLIDES_MAX));
  });

  it.each(['http://cdn.duncit.com/a.jpg', 'javascript:alert(1)', 'cdn.duncit.com/a.jpg'])('refuses %s: only https pictures are drawn', async (url) => {
    const error = await rejection(() => save('VENUE', ['https://cdn.duncit.com/ok.jpg', url]));
    expect(error.extensions.code).toBe('BAD_USER_INPUT');
    await expect(read('VENUE')).resolves.toEqual({ app: 'VENUE', image_urls: [] });
  });

  it.each(['DUNCIT', 'CRM'])('refuses %s on read and on save: only the studio apps have a slider', async (app) => {
    expect((await rejection(() => read(app))).extensions.code).toBe('BAD_USER_INPUT');
    expect((await rejection(() => save(app, ['https://cdn.duncit.com/a.jpg']))).extensions.code).toBe('BAD_USER_INPUT');
  });

  it('lets only platform admins replace the pictures', async () => {
    await expect(save('VENUE', ['https://cdn.duncit.com/t.jpg'], ctxAs('TECH_MANAGER'))).resolves.toHaveProperty('app', 'VENUE');
    await expect(rejection(() => save('VENUE', [], ctxAs('VENUE_OWNER')))).resolves.toBeInstanceOf(GraphQLError);
    await expect(rejection(() => save('VENUE', [], anonymous))).resolves.toBeInstanceOf(GraphQLError);
    await expect(read('VENUE')).resolves.toEqual({ app: 'VENUE', image_urls: ['https://cdn.duncit.com/t.jpg'] });
  });
});
