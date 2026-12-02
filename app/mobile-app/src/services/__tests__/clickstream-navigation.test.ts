import { BackHandler, InteractionManager, Linking, Platform } from 'react-native';

import {
  campaignOf,
  createScreenSignals,
  linkPath,
  queryParams,
  trackLink,
  watchNavigationInput,
} from '../clickstream/navigation';

const originalOS = Platform.OS;
const setOS = (os: string) =>
  Object.defineProperty(Platform, 'OS', { value: os, configurable: true });
const flush = () => new Promise((resolve) => setImmediate(resolve));

afterEach(() => {
  setOS(originalOS);
  jest.restoreAllMocks();
});

describe('link parsing', () => {
  it('decodes a query by hand, skipping empty keys and malformed escapes', () => {
    expect(
      queryParams('duncit://pods/1?utm_source=insta+story&utm_medium=%20dm&&bad=%E0%A4%A#frag'),
    ).toEqual({
      utm_source: 'insta story',
      utm_medium: ' dm',
    });
    expect(queryParams('https://duncit.com/pods')).toEqual({});
    expect(queryParams('x?flag')).toEqual({ flag: '' });
  });

  it('keeps only the path with ids masked, never the link or its query', () => {
    expect(linkPath('https://duncit.com/pods/6650aaaaaaaaaaaaaaaaaaaa/join?token=secret')).toBe(
      '/pods/:id/join',
    );
    expect(linkPath('https://duncit.com')).toBe('/');
    expect(linkPath('duncit://reset-password/1234567890abcdef12')).toBe('/reset-password/:id');
    expect(linkPath('duncit://')).toBe('/');
    expect(linkPath('/clubs/42')).toBe('/clubs/:id');
  });

  it('finds the campaign a link names, shortened, or none', () => {
    expect(campaignOf(`x?utm_source=ig&utm_campaign=${'c'.repeat(100)}&cid=7`)).toEqual({
      utm_source: 'ig',
      utm_campaign: 'c'.repeat(80),
      campaign_id: '7',
    });
    expect(campaignOf('x?campaign=diwali')).toEqual({ campaign_id: 'diwali' });
    expect(campaignOf('x?utm_source=')).toBeNull();
    expect(campaignOf('x?ref=friend')).toBeNull();
  });
});

describe('trackLink', () => {
  it('sends deep_link_opened, and campaign_opened when the link names a campaign', () => {
    const track = jest.fn();
    trackLink('https://duncit.com/pods/42?utm_source=ig', track);
    const micro = { utm_source: 'ig', nav_source: 'campaign' };
    expect(track).toHaveBeenNthCalledWith(1, 'deep_link_opened', { path: '/pods/:id', micro });
    expect(track).toHaveBeenNthCalledWith(2, 'campaign_opened', { path: '/pods/:id', micro });
  });

  it('sends only deep_link_opened for a plain link, and nothing without one', () => {
    const track = jest.fn();
    trackLink('duncit://clubs', track);
    expect(track).toHaveBeenCalledTimes(1);
    expect(track).toHaveBeenCalledWith('deep_link_opened', {
      path: '/clubs',
      micro: { nav_source: 'deep_link' },
    });
    trackLink(null, track);
    expect(track).toHaveBeenCalledTimes(1);
  });
});

describe('createScreenSignals', () => {
  it('times each screen from its change until the interactions it started are done', () => {
    let time = 100;
    let afterInteractions: (() => void) | undefined;
    jest.spyOn(InteractionManager, 'runAfterInteractions').mockImplementation((task) => {
      afterInteractions = task as () => void;
      return { then: jest.fn(), done: jest.fn(), cancel: jest.fn() } as unknown as ReturnType<
        typeof InteractionManager.runAfterInteractions
      >;
    });
    const track = jest.fn();
    const signals = createScreenSignals(track, () => time);
    signals.changed('Home', 20);
    time = 450;
    afterInteractions?.();
    expect(track).toHaveBeenCalledWith('screen_load', { durationMs: 430 });
    signals.changed('PodDetails');
    time = 500;
    afterInteractions?.();
    expect(track).toHaveBeenLastCalledWith('screen_load', { durationMs: 50 });
  });

  it('flags going back and forth between the same two screens', () => {
    jest
      .spyOn(InteractionManager, 'runAfterInteractions')
      .mockImplementation(
        () =>
          ({ then: jest.fn(), done: jest.fn(), cancel: jest.fn() }) as unknown as ReturnType<
            typeof InteractionManager.runAfterInteractions
          >,
      );
    const track = jest.fn();
    const signals = createScreenSignals(track);
    ['Home', 'Search', 'Home'].forEach((name) => signals.changed(name));
    expect(track).not.toHaveBeenCalled();
    signals.changed('Search');
    expect(track).toHaveBeenCalledWith('repeated_navigation');
  });
});

describe('watchNavigationInput', () => {
  function mockLinking(initial: Promise<string | null>) {
    const removeLink = jest.fn();
    let onUrl: ((event: { url: string }) => void) | undefined;
    jest.spyOn(Linking, 'getInitialURL').mockReturnValue(initial);
    jest.spyOn(Linking, 'addEventListener').mockImplementation((_type, handler) => {
      onUrl = handler as (event: { url: string }) => void;
      return { remove: removeLink } as unknown as ReturnType<typeof Linking.addEventListener>;
    });
    return { removeLink, url: (url: string) => onUrl?.({ url }) };
  }

  it('observes the Android back button without handling it, and flags excessive back presses', async () => {
    setOS('android');
    const removeBack = jest.fn();
    let onBack: (() => boolean | null | undefined) | undefined;
    jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_type, handler) => {
      onBack = () => handler({} as Parameters<typeof handler>[0]);
      return { remove: removeBack };
    });
    const links = mockLinking(Promise.resolve(null));
    const track = jest.fn();
    const stop = watchNavigationInput(track);
    expect(onBack?.()).toBe(false);
    expect(track).toHaveBeenCalledWith('back_pressed');
    onBack?.();
    onBack?.();
    onBack?.();
    expect(track).toHaveBeenCalledWith('excessive_back');
    await flush();
    stop();
    expect(removeBack).toHaveBeenCalled();
    expect(links.removeLink).toHaveBeenCalled();
  });

  it('reports the link the app was opened by and every link received after, with no back button on iOS', async () => {
    setOS('ios');
    const back = jest.spyOn(BackHandler, 'addEventListener');
    const links = mockLinking(Promise.resolve('duncit://pods?utm_source=push'));
    const track = jest.fn();
    const stop = watchNavigationInput(track);
    await flush();
    expect(track).toHaveBeenCalledWith(
      'campaign_opened',
      expect.objectContaining({ path: '/pods' }),
    );
    links.url('duncit://clubs');
    expect(track).toHaveBeenCalledWith('deep_link_opened', {
      path: '/clubs',
      micro: { nav_source: 'deep_link' },
    });
    expect(back).not.toHaveBeenCalled();
    stop();
  });

  it('logs, and sends nothing, when the opening link cannot be read', async () => {
    const links = mockLinking(Promise.reject(new Error('no activity')));
    const track = jest.fn();
    const stop = watchNavigationInput(track);
    await flush();
    expect(track).not.toHaveBeenCalled();
    stop();
    expect(links.removeLink).toHaveBeenCalled();
  });
});
