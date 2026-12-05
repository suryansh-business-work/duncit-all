/**
 * A counted nav entry's three-dot menu (`AppNavItem.menu`): what can be done
 * about the waiting work from the sidebar. It shows only while there is a count,
 * sits beside the link (never inside it), opens a page or runs an action, and
 * its labels go through `localizeNav` like the rest of the menu.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router';

import { NavNode } from '../src/chrome/AppSidebar/nav-items';
import { NavRail } from '../src/chrome/AppSidebar/NavRail';
import { localizeNav } from '../src/i18n/localize-nav';
import type { AppNavItem } from '../src/types';

const markRead = vi.fn();
beforeEach(() => markRead.mockClear());

const chats: AppNavItem = {
  label: 'Instagram DMs',
  to: '/dms/instagram',
  icon: 'forum',
  badge: { count: 3, label: '3 unread chats' },
  menu: [
    { key: 'unread', label: 'Show unread chats', icon: 'filterList', to: '/dms/instagram?list=unread' },
    { key: 'read', label: 'Mark all as read', icon: 'markEmailRead', onSelect: markRead },
  ],
};

/** Where the router is, so a choice that opens a page can be seen to. */
function Here() {
  const { pathname, search } = useLocation();
  return <output data-testid="here">{`${pathname}${search}`}</output>;
}

const renderRow = (item: AppNavItem, onNavigate?: () => void) =>
  render(
    <MemoryRouter>
      <NavNode item={item} pathname="/" onNavigate={onNavigate} />
      <Here />
    </MemoryRouter>,
  );

const openMenu = async () => {
  await userEvent.click(screen.getByRole('button', { name: 'More for Instagram DMs' }));
  return screen.getByRole('menu');
};

describe('the three-dot menu beside a count', () => {
  it('sits beside the link, not inside it, and the link keeps its name', () => {
    renderRow(chats);
    const link = screen.getByRole('link', { name: /Instagram DMs/ });
    const button = screen.getByRole('button', { name: 'More for Instagram DMs' });
    expect(link).not.toContainElement(button);
    expect(button).toHaveAttribute('aria-haspopup', 'menu');
    expect(button).not.toHaveAttribute('aria-expanded');
  });

  it('lists every choice, with its icon', async () => {
    renderRow(chats);
    const menu = await openMenu();
    expect(within(menu).getAllByRole('menuitem').map((item) => item.textContent)).toEqual(['Show unread chats', 'Mark all as read']);
    // The open menu is modal: everything behind it, its own button too, is aria-hidden until it closes.
    expect(screen.getByRole('button', { name: 'More for Instagram DMs', hidden: true })).toHaveAttribute('aria-expanded', 'true');
    expect(within(screen.getByTestId('shell-nav-menu-unread')).getByTestId('FilterListIcon')).toBeInTheDocument();
  });

  it('opens the filtered list, closes the menu and tells the drawer to close', async () => {
    const onNavigate = vi.fn();
    renderRow(chats, onNavigate);
    await userEvent.click(within(await openMenu()).getByRole('menuitem', { name: 'Show unread chats' }));
    expect(screen.getByTestId('here')).toHaveTextContent('/dms/instagram?list=unread');
    expect(onNavigate).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('menu')).toBeNull();
    expect(markRead).not.toHaveBeenCalled();
  });

  it('runs an action where it is, without leaving the page or closing the drawer', async () => {
    const onNavigate = vi.fn();
    renderRow(chats, onNavigate);
    await userEvent.click(within(await openMenu()).getByRole('menuitem', { name: 'Mark all as read' }));
    expect(markRead).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('here')).toHaveTextContent(/^\/$/);
    expect(onNavigate).not.toHaveBeenCalled();
  });

  it('runs both when a choice opens a page and acts', async () => {
    const act = vi.fn();
    renderRow({ ...chats, menu: [{ key: 'both', label: 'Open and act', to: '/dms', onSelect: act }] });
    await userEvent.click(within(await openMenu()).getByRole('menuitem', { name: 'Open and act' }));
    expect(screen.getByTestId('here')).toHaveTextContent('/dms');
    expect(act).toHaveBeenCalledTimes(1);
  });

  it('closes on Escape without doing anything', async () => {
    renderRow(chats);
    await openMenu();
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('menu')).toBeNull();
    expect(markRead).not.toHaveBeenCalled();
  });

  it('is not offered once nothing waits, or when there is nothing to do', () => {
    const { unmount } = renderRow({ ...chats, badge: { count: 0 } });
    expect(screen.queryByTestId('shell-nav-menu')).toBeNull();
    unmount();
    renderRow({ ...chats, menu: [] });
    expect(screen.queryByTestId('shell-nav-menu')).toBeNull();
    expect(screen.getByTestId('shell-nav-badge')).toBeInTheDocument();
  });

  it('is left off the icon rail, which has no room for it', () => {
    render(
      <MemoryRouter>
        <NavRail nav={[chats]} />
      </MemoryRouter>,
    );
    expect(screen.queryByTestId('shell-nav-menu')).toBeNull();
  });
});

describe('localizeNav and the menu', () => {
  it('translates a keyed choice and leaves a plain one as it is', () => {
    const t = (key: string) => `t:${key}`;
    const [item] = localizeNav([{ ...chats, menu: [{ key: 'read', label: 'x', labelKey: 'marketing.chats.navMarkAllRead' }, { key: 'plain', label: 'Plain' }] }], t);
    expect(item?.menu?.map((action) => action.label)).toEqual(['t:marketing.chats.navMarkAllRead', 'Plain']);
  });

  it('leaves an entry without a menu without one', () => {
    const [item] = localizeNav([{ label: 'Pods', to: '/pods' }], (key: string) => key);
    expect(item).not.toHaveProperty('menu');
  });
});
