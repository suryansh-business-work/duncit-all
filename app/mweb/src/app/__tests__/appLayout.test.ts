import { describe, expect, it } from 'vitest';
import { bottomNavReserve, isCreatePodRoute, isFullHeightRoute, isHostCreatePodRoute,
  isPodShopRoute,
  ownsScreen,
  pageKey,
  pageTopPadding,
} from '../appLayout';

describe('isCreatePodRoute', () => {
  it.each([
    '/create-pod',
    '/create-pod/',
    '/create-pod/aaaaaaaaaaaaaaaaaaaaaaaa',
    '/clubs/c1/pods/new',
    '/clubs/c1/pods/new/',
    '/clubs/c1/auto-pods/new',
  ])('is true where a pod is created (%s)', (pathname) => {
    expect(isCreatePodRoute(pathname)).toBe(true);
  });

  it.each([
    '/',
    '/create-pod-ideas',
    '/host/create-pod',
    '/clubs/c1/pods',
    '/clubs/c1/pods/newest-pod',
    '/clubs/c1/pods/p9/edit',
    '/clubs/auto-pods',
    '/clubs/pods/new',
  ])('is false anywhere else (%s)', (pathname) => {
    expect(isCreatePodRoute(pathname)).toBe(false);
  });
});

describe('bottomNavReserve', () => {
  it('reserves nothing while the bottom bar is hidden, even on a chat room', () => {
    expect(bottomNavReserve(false, '/')).toBe('0px');
    expect(bottomNavReserve(false, '/chats/room-1')).toBe('0px');
  });

  it('reserves only the bar itself on a full-height chat room', () => {
    expect(isFullHeightRoute('/chats/room-1')).toBe(true);
    expect(bottomNavReserve(true, '/chats/room-1')).toBe('var(--duncit-bottom-nav-height, 64px)');
    expect(bottomNavReserve(true, '/venue-chat/v1')).toBe('var(--duncit-bottom-nav-height, 64px)');
  });

  it('puts the Ask Duncit box right on the bar too, in a new chat and an open one', () => {
    for (const path of ['/ask-duncit', '/ask-duncit/', '/ask-duncit/65f0']) {
      expect(isFullHeightRoute(path)).toBe(true);
      expect(bottomNavReserve(true, path)).toBe('var(--duncit-bottom-nav-height, 64px)');
    }
    expect(isFullHeightRoute('/ask-duncit-help')).toBe(false);
  });

  it('keeps one page through a new Ask Duncit chat getting its address, and every other page its own', () => {
    expect(pageKey('/ask-duncit')).toBe(pageKey('/ask-duncit/65f0'));
    expect(pageKey('/chats/a')).not.toBe(pageKey('/chats/b'));
    expect(pageKey('/ask-duncit-help')).toBe('/ask-duncit-help');
  });

  it('reserves only the bar on the Learnings reel, so the page never scrolls behind it', () => {
    expect(isFullHeightRoute('/learnings')).toBe(true);
    expect(isFullHeightRoute('/learnings/')).toBe(true);
    expect(isFullHeightRoute('/learnings-more')).toBe(false);
    expect(bottomNavReserve(true, '/learnings')).toBe('var(--duncit-bottom-nav-height, 64px)');
  });

  it('adds the breathing gap on a scrolling page, the chat list included', () => {
    expect(isFullHeightRoute('/chats')).toBe(false);
    expect(bottomNavReserve(true, '/chats')).toBe('var(--duncit-bottom-nav-content-offset, 148px)');
    expect(bottomNavReserve(true, '/')).toBe('var(--duncit-bottom-nav-content-offset, 148px)');
  });
});

describe('the host Create a Pod form', () => {
  it('is the host’s /create-pod, with or without a draft id, and not the club editors', () => {
    expect(isHostCreatePodRoute('/create-pod')).toBe(true);
    expect(isHostCreatePodRoute('/create-pod/draft-1')).toBe(true);
    expect(isHostCreatePodRoute('/create-pod-ideas')).toBe(false);
    expect(isHostCreatePodRoute('/clubs/c1/pods/new')).toBe(false);
  });

  it('keeps room under its own sticky bar while the bottom nav is hidden there', () => {
    expect(bottomNavReserve(false, '/create-pod')).not.toBe('0px');
    expect(bottomNavReserve(false, '/settings')).toBe('0px');
  });
});

describe('the Pod Shop screens', () => {
  it('draws the shop and a product page edge to edge, under their own top bar', () => {
    for (const path of ['/shop', '/shop/', '/product/p1']) {
      expect(isPodShopRoute(path)).toBe(true);
      expect(ownsScreen(path)).toBe(true);
    }
    expect(isPodShopRoute('/products/manage')).toBe(false);
    expect(ownsScreen('/products/manage')).toBe(false);
  });

  it('hands checkout the whole screen but keeps its page gutter', () => {
    expect(ownsScreen('/product-checkout')).toBe(true);
    expect(isPodShopRoute('/product-checkout')).toBe(false);
  });
});

describe('your own profile screens', () => {
  it('gives your profile and its settings the whole screen', () => {
    for (const path of ['/profile', '/profile/', '/account', '/account/']) {
      expect(ownsScreen(path)).toBe(true);
    }
    expect(ownsScreen('/account/privacy')).toBe(false);
    expect(ownsScreen('/profile-settings')).toBe(false);
  });
});

describe('the pages native pushes over the tabs', () => {
  it.each([
    '/venue/v1',
    '/venue/v1/',
    '/club/c1',
    '/club/c1/pod/p1',
    '/pod-history',
    '/pod-history/m1',
    '/create-pod',
    '/clubs/c1/pods/new',
  ])(
    'give %s the whole screen, with no app header and no bottom bar',
    (path) => {
      expect(ownsScreen(path)).toBe(true);
    },
  );

  it.each([
    '/',
    '/venues',
    '/clubs',
    '/venue/v1/food/i1',
    '/venue/v1/food-order/o1',
    '/host/dashboard',
    '/pod/p1/media',
  ])('leave the app header on %s', (path) => {
    expect(ownsScreen(path)).toBe(false);
  });
});

describe('pageTopPadding', () => {
  it.each([
    '/',
    '/explore',
    '/clubs',
    '/venues',
    '/cart',
    '/profile',
    '/account',
    '/ask-duncit/a1',
    '/city-launch/l1',
    '/club/c1',
    '/club/c1/pod/p1',
  ])('keeps 16px over %s', (path) => {
    expect(pageTopPadding(path)).toBe(2);
  });

  it.each([
    '/venue/v1',
    '/pod-history',
    '/pod-history/m1',
    '/create-pod',
    '/host/dashboard',
    '/support',
    '/clubs/c1/pods',
    '/policies',
  ])('starts %s 8px under the top', (path) => {
    expect(pageTopPadding(path)).toBe(1);
  });
});
