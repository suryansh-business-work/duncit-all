import { describe, expect, it } from 'vitest';
import { appPage, copy, twoVideos, video } from './__tests__/apps-fixtures';
import { fillSlot, fillSlots, highlightsHtml, learningDetails, learningHtml, pageSlots, playlistHtml, screensHtml, selectedVideoId, slotEnd, slotHtml, slotStart, statHtml, videoSlots } from './apps-render';

const none = new Set<string>();

describe('fillSlot', () => {
  it('replaces only what sits between a slot\'s markers', () => {
    const html = `<p>${slotStart('tagline')}old${slotEnd('tagline')}</p>`;
    expect(fillSlot(html, 'tagline', 'new')).toBe(`<p>${slotStart('tagline')}new${slotEnd('tagline')}</p>`);
  });

  it('leaves a page without the slot, or with its markers out of order, as it was', () => {
    expect(fillSlot('<p>plain</p>', 'tagline', 'x')).toBe('<p>plain</p>');
    const backwards = `${slotEnd('promo')}${slotStart('promo')}`;
    expect(fillSlot(backwards, 'promo', 'x')).toBe(backwards);
  });
});

describe('highlightsHtml', () => {
  it('draws each highlight as a ticked item with its text escaped', () => {
    const html = highlightsHtml(['Accept slots', 'Track <payouts>']);
    expect(html.match(/<li /g)).toHaveLength(2);
    expect(html).toContain('Track &lt;payouts&gt;');
    expect(html).toContain('fa-check');
  });
});

describe('fillSlots', () => {
  it('fills each slot it has content for, an empty string included, and leaves the others as built', () => {
    const html = `${slotHtml('tagline', 'built')}${slotHtml('promo', 'drawn phone')}${slotHtml('about')}`;
    expect(fillSlots(html, { tagline: 'live', promo: '' })).toBe(`${slotHtml('tagline', 'live')}${slotHtml('promo')}${slotHtml('about')}`);
  });
});

describe('pageSlots', () => {
  const app = { name: 'Venue Studio', feature: '/apps/venue/feature.webp' };

  it('fills nothing without a page', () => {
    expect(pageSlots(null, app, copy)).toEqual({});
  });

  it('draws the tagline, highlights, promo video, about text and screenshots, all escaped', () => {
    const slots = pageSlots(appPage({ tagline: 'Book <fast>' }), app, copy);
    expect(slots.tagline).toBe('Book &lt;fast&gt;');
    expect(slots.highlights).toContain('Track &lt;payouts&gt;');
    expect(slots.promo).toContain('Watch the Venue Studio app in action');
    expect(slots.promo).toContain('data-app-promo-player');
    expect(slots.promo).toContain('src="https://cdn.test/promo.mp4"');
    expect(slots.promo).toContain('poster="https://cdn.test/promo.jpg"');
    expect(slots.about).toContain('About this app');
    expect(slots.about).toContain('Run slots &amp; payouts.');
    expect(slots.screens).toContain('<img src="https://cdn.test/s1.webp" alt="A preview of the Venue Studio app"');
  });

  it('uses the feature graphic as the poster when the portal has none', () => {
    expect(pageSlots(appPage({ promo_thumbnail_url: '' }), app, copy).promo).toContain('poster="/apps/venue/feature.webp"');
    expect(pageSlots(appPage({ promo_thumbnail_url: '' }), { ...app, feature: '' }, copy).promo).not.toContain('poster=');
    expect(pageSlots(appPage({ promo_thumbnail_url: '//evil.test/x.jpg' }), app, copy).promo).toContain('poster="#"');
  });

  it('clears the drawn phone for real screens without a video, and keeps the built parts the portal left blank', () => {
    expect(pageSlots(appPage({ promo_video_url: '' }), app, copy).promo).toBe('');
    expect(pageSlots(appPage({ tagline: '', highlights: [], promo_video_url: '', about: '', screenshots: [] }), app, copy)).toEqual({});
  });

  it('never puts a non-web link in a src', () => {
    expect(pageSlots(appPage({ promo_video_url: 'javascript:alert(1)' }), app, copy).promo).toContain('src="#"');
  });
});

describe('screensHtml and statHtml', () => {
  it('draws no strip without screenshots, and a number with its label', () => {
    expect(screensHtml([], 'X', copy)).toBe('');
    expect(statHtml('Total views', '<12>')).toMatch(/<dt[^>]*>Total views<\/dt><dd[^>]*>&lt;12&gt;<\/dd>/);
  });
});

describe('videoSlots', () => {
  it('counts the videos and their views, and draws the course on the linked video with the watched ones ticked', () => {
    const videos = [video({ watched_by_me: true }), video({ id: 'v2', view_count: 3 })];
    const slots = videoSlots(videos, 'v2', copy);
    expect(slots.stats).toMatch(/Learning videos<\/dt><dd[^>]*>2</);
    expect(slots.stats).toMatch(/Total views<\/dt><dd[^>]*>15</);
    expect(slots.learning).toContain('Video 2 of 2');
    expect(slots.learning).toMatch(/data-learning-done[^>]*>1</);
  });
});

describe('selectedVideoId', () => {
  it('opens the video a link names when the list has it, else the first, else none', () => {
    const videos = twoVideos();
    expect(selectedVideoId(videos, 'v2')).toBe('v2');
    expect(selectedVideoId(videos, 'gone')).toBe('v1');
    expect(selectedVideoId(videos, null)).toBe('v1');
    expect(selectedVideoId([], 'v1')).toBe('');
  });
});

describe('learningDetails', () => {
  it('says where the video sits, how long it is, its language and its views', () => {
    const details = learningDetails({ videos: twoVideos(), currentId: 'v2', watched: new Set(['v1']) }, copy.learning);
    expect(details.title).toBe('See payouts');
    expect(details.meta).toBe('Video 2 of 2 · 1:02:05');
    expect(details.progress).toMatchObject({ done: 1, remaining: 1, total: 2, nextId: null, prevId: 'v1' });
    expect(details.about).toEqual(['Language: हिन्दी', '3 views']);
  });

  it('falls back to the first video for an unknown id, and to the language code it has no name for', () => {
    const videos = [video({ language: 'xx' as 'en' })];
    const details = learningDetails({ videos, currentId: 'missing', watched: none }, copy.learning);
    expect(details.video.id).toBe('v1');
    expect(details.about[0]).toBe('Language: xx');
  });
});

describe('playlistHtml', () => {
  it('marks the playing video, ticks a watched one and escapes titles', () => {
    const videos = [video({ title: '<b>One</b>' }), video({ id: 'v2', thumbnail_url: '' })];
    const html = playlistHtml({ videos, currentId: 'v1', watched: new Set(['v2']) }, copy.learning);
    const [first, second] = html.split('</li>');
    expect(first).toContain('aria-current="true"');
    expect(first).toContain('bg-primary-light');
    expect(first).toContain('&lt;b&gt;One&lt;/b&gt;');
    expect(first).toContain('<img');
    expect(first).not.toContain('fa-circle-check');
    expect(second).not.toContain('aria-current');
    expect(second).toContain('fa-circle-check');
    expect(second).toContain('Watched');
    expect(second).not.toContain('<img');
    expect(html).toContain('data-video-id="v2"');
    expect(html).toContain('1:05');
  });
});

describe('learningHtml', () => {
  it('draws a labelled skeleton while loading', () => {
    const html = learningHtml('loading', copy.learning);
    expect(html).toContain('role="status"');
    expect(html.match(/skeleton/g)).toHaveLength(5);
  });

  it('says so when the app has no videos', () => {
    expect(learningHtml({ videos: [], currentId: '', watched: none }, copy.learning)).toContain(copy.learning.empty);
  });

  it('draws the course layout for the selected video, with a native player crawlers can read', () => {
    const html = learningHtml({ videos: twoVideos(), currentId: 'v1', watched: none }, copy.learning);
    expect(html).toContain('<video controls');
    expect(html).toContain('src="https://cdn.test/v1.mp4"');
    expect(html).toMatch(/data-learning-title[^>]*>Accept a slot</);
    expect(html).toContain('Video 1 of 2 · 1:05');
    expect(html).toMatch(/data-learning-total[^>]*>2</);
    expect(html).toContain('How to accept a slot request.');
    expect(html).not.toMatch(/data-learning-next disabled/);
    expect(html).toContain('Videos · 2');
    expect(html).toMatch(/data-learning-info[^>]*aria-label="Video details"/);
  });

  it('switches Next off on the last video', () => {
    expect(learningHtml({ videos: twoVideos(), currentId: 'v2', watched: none }, copy.learning)).toContain('data-learning-next disabled');
  });
});
