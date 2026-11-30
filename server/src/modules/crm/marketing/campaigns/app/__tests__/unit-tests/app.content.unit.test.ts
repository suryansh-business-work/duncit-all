import { POPUP_CTA_LABEL_MAX, POPUP_CTA_URL_MAX } from '@modules/engagement/appPopup/appPopup.validator';
import { CAPTION_MAX, URL_MAX } from '@modules/engagement/officialStatus/officialStatus.validator';
import { APP_LIMITS } from '../../../campaign.limits';
import { APP_CHANNELS } from '../../../campaign.types';
import { assertSays, contentOf, linkTyped, linksOf, said } from '../../app.content';
import { deviceOf, isFor } from '../../app.viewer';

/**
 * What an app campaign may say. A draft may be half-written; launching it asks
 * for the rest, by the rules a notification, a popup or a status made on its
 * own is held to, and each refusal names the field it is about.
 */

const refusal = (run: () => unknown) => {
  try {
    run();
  } catch (error) {
    const { message, extensions } = error as { message: string; extensions: { code: string; field: string } };
    return { message, field: extensions.field, code: extensions.code };
  }
  return null;
};

const image = 'https://ik.imagekit.io/duncit/diwali.jpg';

describe('what a draft keeps', () => {
  it('keeps only its own channel, trimmed, with the rest as it is when nothing was typed', () => {
    const typed = { notification: { title: '  Hello ', body: null }, popup: { cta_label: 'Go' }, status: { caption: 'Hi' } };
    expect(contentOf('NOTIFICATION', typed)).toEqual({
      notification: { title: 'Hello', body: '', image_url: '', link_url: '', silent: false },
      popup: null,
      status: null,
    });
    expect(contentOf('POPUP', typed)).toEqual({ notification: null, popup: { image_url: '', cta_label: 'Go', cta_url: '', close_button_enabled: true }, status: null });
    expect(contentOf('STATUS', typed)).toEqual({ notification: null, popup: null, status: { media_url: '', media_type: 'IMAGE', caption: 'Hi', link_url: '' } });
  });

  it.each(APP_CHANNELS)('may be empty for %s', (channel) => {
    expect(Object.values(contentOf(channel, {})).filter(Boolean)).toHaveLength(1);
  });

  it('keeps what was chosen over what is usual', () => {
    expect(contentOf('NOTIFICATION', { notification: { silent: true } }).notification?.silent).toBe(true);
    expect(contentOf('POPUP', { popup: { close_button_enabled: false } }).popup?.close_button_enabled).toBe(false);
    expect(contentOf('STATUS', { status: { media_type: 'VIDEO' } }).status?.media_type).toBe('VIDEO');
  });

  it('says which field is too long', () => {
    expect(refusal(() => contentOf('NOTIFICATION', { notification: { title: 'a'.repeat(121) } }))).toMatchObject({ field: 'notification.title', code: 'BAD_USER_INPUT' });
    expect(refusal(() => contentOf('POPUP', { popup: { cta_label: 'a'.repeat(61) } }))).toMatchObject({ field: 'popup.cta_label' });
    expect(refusal(() => contentOf('STATUS', { status: { caption: 'a'.repeat(301) } }))).toMatchObject({ field: 'status.caption' });
  });
});

describe('its limits', () => {
  it('are those of a popup and a status made on their own', () => {
    expect(APP_LIMITS).toMatchObject({ urlMax: URL_MAX, ctaLabelMax: POPUP_CTA_LABEL_MAX, ctaUrlMax: POPUP_CTA_URL_MAX, captionMax: CAPTION_MAX });
  });
});

describe('what a notification needs before it goes out', () => {
  const check = (notification: Record<string, unknown>) => refusal(() => assertSays({ channel: 'NOTIFICATION', content: contentOf('NOTIFICATION', { notification }) }));
  const ready = { title: 'Pods this weekend', body: 'See what is on' };

  it('goes out with a title and a body, with or without a picture and a link', () => {
    expect(check(ready)).toBeNull();
    expect(check({ ...ready, image_url: image, link_url: '/earn' })).toBeNull();
    expect(check({ ...ready, link_url: 'https://duncit.com/diwali' })).toBeNull();
    expect(check({ title: 'New', body: 'Today' })).toBeNull();
  });

  it.each([
    [{ body: 'x' }, 'notification.title', 'Title required'],
    [{ title: 'x' }, 'notification.body', 'Body required'],
    [{ ...ready, title: ' Hi ' }, 'notification.title', 'Write a title of at least 3 characters'],
    [{ ...ready, body: 'Soon' }, 'notification.body', 'Write a message of at least 5 characters'],
    [{ ...ready, image_url: 'diwali.jpg' }, 'notification.image_url', 'notification.image_url must be an http(s) URL — please upload through the media picker'],
    [{ ...ready, link_url: 'javascript:alert(1)' }, 'notification.link_url', 'A link must be an app path such as /earn or a web address (https://…)'],
  ])('refuses %j', (notification, field, message) => {
    expect(check(notification)).toEqual({ field, message, code: 'BAD_USER_INPUT' });
  });

  it('refuses one saved with nothing to say', () => {
    expect(refusal(() => assertSays({ channel: 'NOTIFICATION', content: { notification: null, popup: null, status: null } }))).toMatchObject({ field: 'notification.title' });
  });
});

describe('what a popup needs before it is shown', () => {
  const check = (popup: Record<string, unknown>) => refusal(() => assertSays({ channel: 'POPUP', content: contentOf('POPUP', { popup }) }));

  it('is shown with a picture, with or without a button', () => {
    expect(check({ image_url: image })).toBeNull();
    expect(check({ image_url: image, cta_label: 'See pods', cta_url: '/pod-ideas' })).toBeNull();
  });

  it.each([
    [{}, 'popup.image_url', 'Popup image is required'],
    [{ image_url: 'data:image/png;base64,AA' }, 'popup.image_url', 'popup.image_url must be an http(s) URL — please upload through the media picker'],
    [{ image_url: image, cta_url: '/earn' }, 'popup.cta_label', 'A CTA link needs a button label'],
    [{ image_url: image, cta_label: 'Go', cta_url: 'intent://scan' }, 'popup.cta_url', 'A CTA link must be an app path such as /earn or a web address (https://…)'],
    [{ image_url: image, cta_label: 'Go' }, 'popup.cta_url', 'A button needs a link to open'],
  ])('refuses %j', (popup, field, message) => {
    expect(check(popup)).toEqual({ field, message, code: 'BAD_USER_INPUT' });
  });

  it('refuses one saved with nothing to show', () => {
    expect(refusal(() => assertSays({ channel: 'POPUP', content: { notification: null, popup: null, status: null } }))).toMatchObject({ field: 'popup.image_url' });
  });
});

describe('what a status needs before it is shown', () => {
  const check = (status: Record<string, unknown>) => refusal(() => assertSays({ channel: 'STATUS', content: contentOf('STATUS', { status }) }));

  it('is shown with a picture or a video, a caption and a link to our pages or an https one', () => {
    expect(check({ media_url: image, caption: 'Happy Diwali', link_url: '/pod-ideas' })).toBeNull();
    expect(check({ media_url: image, media_type: 'VIDEO', link_url: 'https://duncit.com' })).toBeNull();
  });

  it.each([
    [{}, 'status.media_url', 'Pick an image or a video'],
    [{ media_url: 'diwali.jpg' }, 'status.media_url', 'status.media_url must be an http(s) URL — please upload through the media picker'],
    [{ media_url: image, link_url: 'http://duncit.com' }, 'status.link_url', 'Use an in-app path such as /pod-ideas, or a full https:// address'],
  ])('refuses %j', (status, field, message) => {
    expect(check(status)).toEqual({ field, message, code: 'BAD_USER_INPUT' });
  });

  it('refuses one saved with nothing to show', () => {
    expect(refusal(() => assertSays({ channel: 'STATUS', content: { notification: null, popup: null, status: null } }))).toMatchObject({ field: 'status.media_url' });
  });
});

describe('the one link a campaign has', () => {
  const none = { notification: null, popup: null, status: null };

  it('is the notification’s, the button’s or the slide’s', () => {
    expect(linkTyped({ channel: 'NOTIFICATION', content: contentOf('NOTIFICATION', { notification: { link_url: '/a' } }) })).toBe('/a');
    expect(linkTyped({ channel: 'POPUP', content: contentOf('POPUP', { popup: { cta_url: '/b' } }) })).toBe('/b');
    expect(linkTyped({ channel: 'STATUS', content: contentOf('STATUS', { status: { link_url: '/c' } }) })).toBe('/c');
  });

  it.each(APP_CHANNELS)('is nothing for %s with nothing to say', (channel) => {
    expect(linkTyped({ channel, content: none })).toBe('');
  });

  it('is given to members as it was typed when it is an app path, and not at all when there is none', async () => {
    const utm = { source: 'push', medium: 'campaign', campaign: 'weekend-1a2b3c' };
    expect(await linksOf({ channel: 'NOTIFICATION', content: contentOf('NOTIFICATION', { notification: { link_url: '/earn' } }), utm })).toEqual([{ url: '/earn', kind: 'LINK' }]);
    expect(await linksOf({ channel: 'POPUP', content: contentOf('POPUP', { popup: { cta_url: '/earn' } }), utm: null })).toEqual([{ url: '/earn', kind: 'CTA' }]);
    expect(await linksOf({ channel: 'STATUS', content: none, utm })).toEqual([]);
  });

  it('has its own content read, or says there is none', () => {
    const content = contentOf('POPUP', { popup: { image_url: image } });
    expect(said({ content }, 'popup').image_url).toBe(image);
    expect(() => said({ content }, 'status')).toThrow('It has nothing to show');
  });
});

describe('the device somebody is on', () => {
  const from = (headers: Record<string, string>) => deviceOf({ req: { headers } as never });

  it('is told from the request, for the website, for both apps, and for an app from before it said which it is', () => {
    expect(from({ 'x-duncit-surface': 'MWEB' })).toBe('WEB');
    expect(from({ 'x-duncit-surface': 'NATIVE', 'x-duncit-platform': 'ios' })).toBe('IOS');
    expect(from({ 'x-duncit-surface': 'NATIVE', 'user-agent': 'okhttp/4.12.0' })).toBe('ANDROID');
  });

  it('is nobody’s for a caller that is none of the apps', () => {
    expect(from({})).toBeNull();
    expect(deviceOf({ req: {} as never })).toBeNull();
  });

  it('has to be one that was chosen; a caller on no known device counts only when all were', () => {
    expect(isFor(['WEB', 'IOS'], 'IOS')).toBe(true);
    expect(isFor(['WEB', 'IOS'], 'ANDROID')).toBe(false);
    expect(isFor(['WEB', 'ANDROID', 'IOS'], null)).toBe(true);
    expect(isFor(['WEB', 'ANDROID'], null)).toBe(false);
  });
});
