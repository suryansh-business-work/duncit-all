/**
 * Duncit PATCH (keep on re-vendor): the two picture writes. The Docker build runs this spec, because no workflow
 * runs the gateway's own tests.
 *
 * The regression: on the current WhatsApp Web build `ProfilePicThumb.find` throws
 * "findImpl called with a non-WAWebWid id" for an id string, and it is reached only for a picture the page has not
 * cached. Both writes answered "Internal server error" and nothing was sent to WhatsApp.
 */
import * as ssrfGuard from '../../common/security/ssrf-guard';
import { BadRequestException, ForbiddenException, InternalServerErrorException } from '@nestjs/common';
import { toPicture } from './wwebjs-picture';
import { runWriteInPage, type PageWrite } from './wwebjs-page-writes';
import { pictureWriteError } from '../../common/errors/picture-write.error';
import { EnginePageError } from '../../common/errors/engine-page.error';
import { LoggerService } from '../../common/services/logger.service';

const GROUP = '120363000000000001@g.us';
const COMMUNITY = '120363000000000002@g.us';

describe('the picture write in the page', () => {
  const g = globalThis as unknown as { window?: unknown };
  afterEach(() => {
    delete g.window;
  });

  /** A Wid as the page's factory builds it: an object, which the collection insists on. */
  const createWid = (id: string) => ({ _serialized: id });

  const installPage = (cached: boolean) => {
    const thumb = { canSet: () => true };
    const find = jest.fn((id: unknown) =>
      typeof id === 'string'
        ? Promise.reject(new Error('ProfilePicThumbCollection.findImpl called with a non-WAWebWid id'))
        : Promise.resolve(thumb),
    );
    const sendSetPicture = jest.fn().mockResolvedValue({ status: 200 });
    const modules: Record<string, unknown> = {
      WAWebWidFactory: { createWid },
      WAWebCollections: { ProfilePicThumb: { get: () => (cached ? thumb : undefined), find } },
      WAWebContactProfilePicThumbBridge: { sendSetPicture },
    };
    g.window = {
      require: (name: string) => modules[name],
      WWebJS: { cropAndResizeImage: () => Promise.resolve('data:image/jpeg;base64,AAAA') },
    };
    return { find, sendSetPicture };
  };

  const write = (chatId: string): PageWrite => ({
    kind: 'picture',
    chatId,
    picture: { mimetype: 'image/png', data: 'AAAA' },
  });

  it.each([
    ['a group', GROUP],
    ['a parent community', COMMUNITY],
  ])('sets the picture of %s whose picture the page has not cached', async (_kind, chatId) => {
    const { find, sendSetPicture } = installPage(false);

    await expect(runWriteInPage(write(chatId))).resolves.toEqual({ status: 200 });

    expect(find).toHaveBeenCalledWith(createWid(chatId));
    expect(sendSetPicture).toHaveBeenCalledWith(
      createWid(chatId),
      'data:image/jpeg;base64,AAAA',
      'data:image/jpeg;base64,AAAA',
    );
  });

  it('does not ask for a picture the page already holds', async () => {
    const { find, sendSetPicture } = installPage(true);

    await expect(runWriteInPage(write(GROUP))).resolves.toEqual({ status: 200 });

    expect(find).not.toHaveBeenCalled();
    expect(sendSetPicture).toHaveBeenCalledTimes(1);
  });
});

describe('the picture to send', () => {
  const base64 = Buffer.from([1, 2, 3]).toString('base64');

  afterEach(() => {
    jest.restoreAllMocks();
  });

  const serve = (contentType: string) =>
    jest
      .spyOn(ssrfGuard, 'withSafeFetch')
      .mockImplementation((async (_url: string, _init: unknown, consume: (response: Response) => Promise<unknown>) =>
        consume(new Response(Buffer.from([1, 2, 3]), { headers: { 'content-type': contentType } }))) as never);

  // The DTO declares image/jpeg for every address that names no type; the served type is the one that counts.
  it.each(['image/png', 'image/jpeg', 'image/webp'])('takes an address that serves %s', async type => {
    serve(type);

    const picture = await toPicture({ mimetype: 'image/jpeg', data: 'https://example.com/g' }, undefined);

    expect(picture.mimetype).toBe(type);
    expect(picture.data).toBe(base64);
  });

  it('keeps the declared type when the host serves a generic one', async () => {
    serve('application/octet-stream');

    const picture = await toPicture({ mimetype: 'image/jpeg', data: 'https://example.com/g' }, undefined);

    expect(picture.mimetype).toBe('image/jpeg');
  });

  it.each(['text/html; charset=utf-8', 'image/svg+xml', 'application/pdf'])(
    'refuses an address that serves %s with a 400',
    async type => {
      serve(type);

      await expect(toPicture({ mimetype: 'image/jpeg', data: 'https://example.com/g' }, undefined)).rejects.toThrow(
        BadRequestException,
      );
    },
  );

  it('refuses base64 declared as something that is no picture', async () => {
    await expect(toPicture({ mimetype: 'text/plain', data: base64 }, undefined)).rejects.toThrow('this is text/plain');
  });

  it('names a payload with no type', async () => {
    await expect(toPicture({ mimetype: '', data: base64 }, undefined)).rejects.toThrow('this is untyped');
  });
});

describe('what a failed picture write answers', () => {
  it('passes an HTTP error through, it already says what happened', () => {
    const refusal = new ForbiddenException('not an admin');

    expect(pictureWriteError('s', refusal)).toBe(refusal);
  });

  it('keeps the 500 for a failure inside the engine and says what it was, on its first line', () => {
    const failure = new Error('findImpl called with a non-WAWebWid id\n    at https://static.whatsapp.net/x.js:1:1');

    const answer = pictureWriteError('s', failure);

    expect(answer).toBeInstanceOf(EnginePageError);
    expect(answer).toBeInstanceOf(InternalServerErrorException);
    expect(answer.message).toBe('WhatsApp Web rejected the operation: Error: findImpl called with a non-WAWebWid id');
    expect(answer.cause).toBe(failure);
  });

  it('logs the message of an error that carries no stack, so the reason is not lost', () => {
    const log = jest.spyOn(LoggerService.prototype, 'error').mockImplementation(() => undefined);
    const failure = new Error('the page is gone');
    failure.stack = undefined;

    pictureWriteError('s1', failure);

    expect(log).toHaveBeenCalledWith('A picture write failed inside the engine', 'the page is gone', {
      sessionId: 's1',
    });
    log.mockRestore();
  });

  it('says the image could not be read for a rejection that is no Error', () => {
    const event = { type: 'error' };

    const answer = pictureWriteError('s', event);

    expect(answer.message).toContain('the image could not be read');
    expect((answer.cause as Error).cause).toBe(event);
  });
});
