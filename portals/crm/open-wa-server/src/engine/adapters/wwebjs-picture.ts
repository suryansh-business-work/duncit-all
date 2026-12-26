import { BadRequestException } from '@nestjs/common';
import { type MessageMedia } from 'whatsapp-web.js';
import { type MediaInput } from '../interfaces/whatsapp-engine.interface';
import { markNothingSent } from '../../common/errors/engine-not-sent.error';
import { toMessageMedia } from './wwebjs-messaging';

/**
 * Duncit PATCH (keep on re-vendor): the picture to send, for a group's and for the account's own, refused with a
 * 400 when the address served something that is no picture. The served content type is read here
 * (`trustDeclaredType: false`): the DTO declares `image/jpeg` for every address that names none, which would pass
 * an HTML error page on to the canvas as a JPEG. An SVG is refused as on Baileys.
 */
export async function toPicture(media: MediaInput, sessionProxyUrl: string | undefined): Promise<MessageMedia> {
  const picture = await toMessageMedia(media, sessionProxyUrl, { trustDeclaredType: false });
  const type = picture.mimetype.split(';', 1)[0].trim().toLowerCase();
  if (!type.startsWith('image/') || type === 'image/svg+xml') {
    throw markNothingSent(
      new BadRequestException(`The picture must be a PNG, JPEG or WebP image, but this is ${type || 'untyped'}`),
    );
  }
  return picture;
}
