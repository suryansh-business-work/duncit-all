/**
 * The portal page scroller goes back to the top on a new page, and only then.
 *
 * jsdom lays nothing out, so `scrollTop` is a writable own property the test
 * sets (the reader scrolled down) and reads back (what the hook did).
 */
import { useRef } from 'react';
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Link, useSearchParams } from 'react-router';

import { isChatPath, useRouteScrollTop } from '../src/hooks/useRouteScrollTop';

function scrolledDown(node: HTMLElement | null) {
  if (node) Object.defineProperty(node, 'scrollTop', { configurable: true, writable: true, value: 640 });
}

function Page({ withScroller = true }: Readonly<{ withScroller?: boolean }>) {
  const ref = useRef<HTMLElement>(null);
  const [, setParams] = useSearchParams();
  useRouteScrollTop(ref);
  return (
    <>
      <Link to="/pods">pods</Link>
      <Link to="/chats/recent">chats</Link>
      <Link to="/dms/instagram">instagram dms</Link>
      <Link to="/dms/followers">followers</Link>
      <button type="button" onClick={() => setParams({ selectedtab: 'past' })}>
        past
      </button>
      {withScroller && (
        <main ref={ref} data-testid="scroller" />
      )}
    </>
  );
}

function renderAt(path: string, withScroller?: boolean) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Page withScroller={withScroller} />
    </MemoryRouter>,
  );
  scrolledDown(screen.queryByTestId('scroller'));
  return userEvent.setup();
}

const scroller = () => screen.getByTestId('scroller');

describe('useRouteScrollTop', () => {
  it('leaves the scroll where it is on the first render', () => {
    renderAt('/');
    expect(scroller().scrollTop).toBe(640);
  });

  it('scrolls the page back to the top when another page opens', async () => {
    const u = renderAt('/');
    await u.click(screen.getByRole('link', { name: 'pods' }));
    expect(scroller().scrollTop).toBe(0);
  });

  it('keeps the place when only the query string changes', async () => {
    const u = renderAt('/');
    await u.click(screen.getByRole('button', { name: 'past' }));
    expect(scroller().scrollTop).toBe(640);
  });

  it('leaves a chat screen to its own scroll', async () => {
    const u = renderAt('/');
    await u.click(screen.getByRole('link', { name: 'chats' }));
    expect(scroller().scrollTop).toBe(640);
    await u.click(screen.getByRole('link', { name: 'instagram dms' }));
    expect(scroller().scrollTop).toBe(640);
  });

  it('scrolls to the top when a chat screen is left for a list page', async () => {
    const u = renderAt('/chats/recent');
    await u.click(screen.getByRole('link', { name: 'followers' }));
    expect(scroller().scrollTop).toBe(0);
  });

  it('does nothing when there is no scroller', async () => {
    const u = renderAt('/', false);
    await u.click(screen.getByRole('link', { name: 'pods' }));
    expect(screen.queryByTestId('scroller')).toBeNull();
  });
});

describe('isChatPath', () => {
  it.each([
    '/chats/recent',
    '/venues/chats',
    '/venues/pods/DUN-POD-4821/chat',
    '/openwa/chats',
    '/c/conv-17',
    '/live-chat',
    '/messages',
    '/dms/instagram',
  ])('treats %s as a chat screen', (path) => {
    expect(isChatPath(path)).toBe(true);
  });

  it.each([
    '/',
    '/pods',
    '/dms',
    '/dms/comments',
    '/dms/followers',
    '/dms/automation',
    '/clubs/chatterbox',
    '/whatsapp/logs',
  ])('treats %s as an ordinary page', (path) => {
    expect(isChatPath(path)).toBe(false);
  });
});
